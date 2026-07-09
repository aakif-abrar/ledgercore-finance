import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { recordAudit } from "@/lib/audit";
import { formatInvoiceNumber } from "@/lib/money/invoice-number";
import {
  assertPaymentIsApplicable,
  computeBalanceDue,
  computeInvoiceTotals,
  computeLine,
  deriveInvoiceStatus,
  sumPayments,
  toMoneyString,
} from "@/lib/money";
import type { InvoiceInput, PaymentInput } from "@/lib/validation/schemas";

export class InvoiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvoiceError";
  }
}

/**
 * Claims the next invoice number for an organization.
 *
 * The increment is atomic at the database level, so two concurrent callers
 * receive different sequence values. Must run inside the transaction that
 * writes the invoice, otherwise a rolled-back invoice would burn a number.
 */
async function claimInvoiceNumber(tx: Prisma.TransactionClient, organizationId: string): Promise<string> {
  const organization = await tx.organization.update({
    where: { id: organizationId },
    data: { nextInvoiceNumber: { increment: 1 } },
    select: { invoicePrefix: true, nextInvoiceNumber: true },
  });

  // The update returns the value *after* incrementing, so the number this call
  // owns is one less.
  const sequence = organization.nextInvoiceNumber - 1;
  return formatInvoiceNumber(organization.invoicePrefix, new Date().getFullYear(), sequence);
}

/** Totals are always recomputed on the server. A total sent by the browser is ignored. */
export async function createInvoice(
  organizationId: string,
  userId: string,
  currency: string,
  input: InvoiceInput,
) {
  const client = await prisma.client.findFirst({ where: { id: input.clientId, organizationId } });
  if (!client) throw new InvoiceError("Client not found in this organization");

  const totals = computeInvoiceTotals(input.items, input.discountAmount);

  return prisma.$transaction(async (tx) => {
    const invoiceNumber = await claimInvoiceNumber(tx, organizationId);

    const invoice = await tx.invoice.create({
      data: {
        organizationId,
        clientId: input.clientId,
        invoiceNumber,
        status: "DRAFT",
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        currency,
        subtotal: toMoneyString(totals.subtotal),
        discountAmount: toMoneyString(totals.discountAmount),
        taxAmount: toMoneyString(totals.taxAmount),
        totalAmount: toMoneyString(totals.totalAmount),
        amountPaid: "0.00",
        balanceDue: toMoneyString(totals.totalAmount),
        notes: input.notes,
        terms: input.terms,
        createdById: userId,
        items: {
          create: input.items.map((item, position) => {
            const line = computeLine(item);
            return {
              description: item.description,
              position,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              taxRate: item.taxRate,
              lineSubtotal: toMoneyString(line.lineSubtotal),
              lineTax: toMoneyString(line.lineTax),
              lineTotal: toMoneyString(line.lineTotal),
            };
          }),
        },
      },
      include: { items: true },
    });

    await recordAudit(tx, {
      organizationId,
      actorId: userId,
      action: "invoice.created",
      entityType: "Invoice",
      entityId: invoice.id,
      afterData: { invoiceNumber, totalAmount: toMoneyString(totals.totalAmount) },
    });

    return invoice;
  });
}

export async function markInvoiceSent(organizationId: string, userId: string, invoiceId: string) {
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, organizationId } });
  if (!invoice) throw new InvoiceError("Invoice not found");
  if (invoice.status !== "DRAFT") throw new InvoiceError("Only a draft invoice can be marked as sent");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: { status: "SENT" },
    });
    await recordAudit(tx, {
      organizationId,
      actorId: userId,
      action: "invoice.sent",
      entityType: "Invoice",
      entityId: invoiceId,
      beforeData: { status: invoice.status },
      afterData: { status: "SENT" },
    });
    return updated;
  });
}

export async function voidInvoice(organizationId: string, userId: string, invoiceId: string) {
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, organizationId } });
  if (!invoice) throw new InvoiceError("Invoice not found");
  if (invoice.status === "VOID") throw new InvoiceError("Invoice is already void");

  return prisma.$transaction(async (tx) => {
    // Checked inside the transaction so a concurrent payment cannot slip in.
    const paymentCount = await tx.payment.count({ where: { invoiceId } });
    if (paymentCount > 0) {
      throw new InvoiceError("Remove the recorded payments before voiding this invoice");
    }

    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: { status: "VOID", balanceDue: "0.00" },
    });
    await recordAudit(tx, {
      organizationId,
      actorId: userId,
      action: "invoice.voided",
      entityType: "Invoice",
      entityId: invoiceId,
      beforeData: { status: invoice.status },
      afterData: { status: "VOID" },
    });
    return updated;
  });
}

/** Copies an invoice into a fresh draft with a new number. */
export async function duplicateInvoice(
  organizationId: string,
  userId: string,
  currency: string,
  invoiceId: string,
) {
  const source = await prisma.invoice.findFirst({
    where: { id: invoiceId, organizationId },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!source) throw new InvoiceError("Invoice not found");

  return createInvoice(organizationId, userId, currency, {
    clientId: source.clientId,
    issueDate: new Date(),
    dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    discountAmount: source.discountAmount.toFixed(2),
    notes: source.notes ?? undefined,
    terms: source.terms ?? undefined,
    items: source.items.map((item) => ({
      description: item.description,
      quantity: item.quantity.toString(),
      unitPrice: item.unitPrice.toFixed(2),
      taxRate: item.taxRate.toString(),
    })),
  });
}

/**
 * Recomputes amountPaid, balanceDue, and status from the invoice's payments.
 *
 * Called after any payment is added or removed. Because status is derived
 * rather than mutated, removing a payment from a PAID invoice correctly returns
 * it to PARTIALLY_PAID, SENT, or OVERDUE.
 */
async function recalculateInvoice(tx: Prisma.TransactionClient, invoiceId: string) {
  const invoice = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { payments: true },
  });

  if (invoice.status === "VOID") return invoice;

  const amountPaid = sumPayments(invoice.payments.map((payment) => payment.amount.toFixed(2)));
  const balanceDue = computeBalanceDue(invoice.totalAmount.toFixed(2), amountPaid);
  const status = deriveInvoiceStatus({
    currentStatus: invoice.status,
    totalAmount: invoice.totalAmount.toFixed(2),
    amountPaid,
    dueDate: invoice.dueDate,
  });

  return tx.invoice.update({
    where: { id: invoiceId },
    data: {
      amountPaid: toMoneyString(amountPaid),
      balanceDue: toMoneyString(balanceDue),
      status,
    },
  });
}

export async function recordPayment(organizationId: string, userId: string, input: PaymentInput) {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { id: input.invoiceId, organizationId },
    });
    if (!invoice) throw new InvoiceError("Invoice not found");
    if (invoice.status === "VOID") throw new InvoiceError("A void invoice cannot accept payments");
    if (invoice.status === "DRAFT") throw new InvoiceError("Mark the invoice as sent before recording a payment");

    assertPaymentIsApplicable(input.amount, invoice.balanceDue.toFixed(2));

    const payment = await tx.payment.create({
      data: {
        organizationId,
        invoiceId: input.invoiceId,
        amount: input.amount,
        currency: invoice.currency,
        paidAt: input.paidAt,
        method: input.method,
        reference: input.reference,
        notes: input.notes,
        recordedById: userId,
      },
    });

    await recalculateInvoice(tx, input.invoiceId);
    await recordAudit(tx, {
      organizationId,
      actorId: userId,
      action: "payment.recorded",
      entityType: "Payment",
      entityId: payment.id,
      afterData: { invoiceId: input.invoiceId, amount: toMoneyString(input.amount) },
    });

    return payment;
  });
}

export async function removePayment(organizationId: string, userId: string, paymentId: string) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({ where: { id: paymentId, organizationId } });
    if (!payment) throw new InvoiceError("Payment not found");

    await tx.payment.delete({ where: { id: paymentId } });
    await recalculateInvoice(tx, payment.invoiceId);
    await recordAudit(tx, {
      organizationId,
      actorId: userId,
      action: "payment.removed",
      entityType: "Payment",
      entityId: paymentId,
      beforeData: { invoiceId: payment.invoiceId, amount: payment.amount.toFixed(2) },
    });
  });
}

/** Flags invoices whose due date has passed while a balance remains. */
export async function refreshOverdueInvoices(organizationId: string): Promise<number> {
  const result = await prisma.invoice.updateMany({
    where: {
      organizationId,
      status: "SENT",
      dueDate: { lt: new Date(new Date().setHours(0, 0, 0, 0)) },
      balanceDue: { gt: 0 },
    },
    data: { status: "OVERDUE" },
  });
  return result.count;
}
