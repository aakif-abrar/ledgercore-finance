/**
 * Seeds a demo organization. Idempotent: re-running leaves an existing seed alone.
 *
 * All names and figures below are fictional. The demo password is for local
 * development only.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { computeInvoiceTotals, computeLine, toMoneyString } from "../src/lib/money";
import { formatInvoiceNumber } from "../src/lib/money/invoice-number";

const prisma = new PrismaClient();

const DEMO_PASSWORD = "DemoPass123!";
const ORG_SLUG = "northwind-studio";

interface SeedItem {
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
}

interface SeedInvoice {
  clientIndex: number;
  daysAgoIssued: number;
  dueInDays: number;
  status: "DRAFT" | "SENT" | "PARTIALLY_PAID" | "PAID" | "OVERDUE";
  discount: string;
  items: SeedItem[];
  paid?: string;
}

const CLIENTS = [
  { name: "Marta Ellis", companyName: "Bluewave Retail", email: "billing@bluewave.example", billingAddress: "12 Harbour Road\nBristol" },
  { name: "Owen Pierce", companyName: "Pierce Logistics", email: "accounts@pierce.example", billingAddress: "88 Depot Lane\nLeeds" },
  { name: "Sana Rahim", companyName: "Rahim Architecture", email: "hello@rahim.example", billingAddress: "3 Kiln Street\nManchester" },
  { name: "Tobias Frank", companyName: "Frank & Co", email: "finance@frankco.example", billingAddress: "40 Mill Yard\nGlasgow" },
];

const INVOICES: SeedInvoice[] = [
  {
    clientIndex: 0,
    daysAgoIssued: 75,
    dueInDays: 14,
    status: "PAID",
    discount: "0",
    items: [
      { description: "Brand identity workshop", quantity: "2", unitPrice: "850.00", taxRate: "20" },
      { description: "Logo design", quantity: "1", unitPrice: "1200.00", taxRate: "20" },
    ],
  },
  {
    clientIndex: 1,
    daysAgoIssued: 50,
    dueInDays: 30,
    status: "PAID",
    discount: "100.00",
    items: [{ description: "Fleet dashboard build", quantity: "40", unitPrice: "95.00", taxRate: "20" }],
  },
  {
    clientIndex: 2,
    daysAgoIssued: 33,
    dueInDays: 14,
    status: "PARTIALLY_PAID",
    discount: "0",
    items: [
      { description: "Site survey", quantity: "1", unitPrice: "600.00", taxRate: "20" },
      { description: "3D visualisation", quantity: "3", unitPrice: "450.00", taxRate: "20" },
    ],
    paid: "800.00",
  },
  {
    clientIndex: 3,
    daysAgoIssued: 40,
    dueInDays: 7,
    status: "OVERDUE",
    discount: "0",
    items: [{ description: "Quarterly retainer", quantity: "1", unitPrice: "2400.00", taxRate: "20" }],
  },
  {
    clientIndex: 0,
    daysAgoIssued: 8,
    dueInDays: 21,
    status: "SENT",
    discount: "0",
    items: [{ description: "Campaign landing pages", quantity: "5", unitPrice: "320.00", taxRate: "20" }],
  },
  {
    clientIndex: 2,
    daysAgoIssued: 2,
    dueInDays: 30,
    status: "DRAFT",
    discount: "0",
    items: [{ description: "Planning consultation", quantity: "4", unitPrice: "175.00", taxRate: "0" }],
  },
];

const EXPENSES = [
  { vendor: "Figma", category: "Software", amount: "45.00", daysAgo: 5 },
  { vendor: "Adobe", category: "Software", amount: "59.99", daysAgo: 12 },
  { vendor: "Northern Rail", category: "Travel", amount: "128.40", daysAgo: 20 },
  { vendor: "Office Depot", category: "Office", amount: "76.15", daysAgo: 34 },
  { vendor: "Vercel", category: "Software", amount: "20.00", daysAgo: 40 },
  { vendor: "City Cabs", category: "Travel", amount: "31.50", daysAgo: 61 },
];

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const daysFrom = (base: Date, days: number) => new Date(base.getTime() + days * 24 * 60 * 60 * 1000);

async function main() {
  const existing = await prisma.organization.findUnique({ where: { slug: ORG_SLUG } });
  if (existing) {
    console.log("Seed data already present. Skipping.");
    return;
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const owner = await prisma.user.create({
    data: { name: "Aakif Abrar", email: "owner@ledgercore.local", passwordHash },
  });
  const accountant = await prisma.user.create({
    data: { name: "Dana Reeves", email: "accountant@ledgercore.local", passwordHash },
  });
  const viewer = await prisma.user.create({
    data: { name: "Sam Okoro", email: "viewer@ledgercore.local", passwordHash },
  });

  const organization = await prisma.organization.create({
    data: {
      name: "Northwind Studio",
      slug: ORG_SLUG,
      defaultCurrency: "USD",
      invoicePrefix: "INV",
      email: "hello@northwind.example",
      address: "5 Foundry Walk\nSheffield",
    },
  });

  await prisma.membership.createMany({
    data: [
      { organizationId: organization.id, userId: owner.id, role: "OWNER" },
      { organizationId: organization.id, userId: accountant.id, role: "ACCOUNTANT" },
      { organizationId: organization.id, userId: viewer.id, role: "VIEWER" },
    ],
  });

  const categories = await Promise.all(
    [
      { name: "Software", color: "#0891b2" },
      { name: "Travel", color: "#f59e0b" },
      { name: "Office", color: "#8b5cf6" },
    ].map((category) => prisma.expenseCategory.create({ data: { ...category, organizationId: organization.id } })),
  );

  const clients = await Promise.all(
    CLIENTS.map((client) => prisma.client.create({ data: { ...client, organizationId: organization.id } })),
  );

  let sequence = 1;
  for (const seed of INVOICES) {
    const totals = computeInvoiceTotals(seed.items, seed.discount);
    const issueDate = daysAgo(seed.daysAgoIssued);
    const dueDate = daysFrom(issueDate, seed.dueInDays);

    const amountPaid = seed.status === "PAID" ? totals.totalAmount.toFixed(2) : (seed.paid ?? "0.00");
    const balanceDue = totals.totalAmount.minus(amountPaid);

    const invoice = await prisma.invoice.create({
      data: {
        organizationId: organization.id,
        clientId: clients[seed.clientIndex].id,
        invoiceNumber: formatInvoiceNumber("INV", issueDate.getFullYear(), sequence),
        status: seed.status,
        issueDate,
        dueDate,
        currency: "USD",
        subtotal: toMoneyString(totals.subtotal),
        discountAmount: toMoneyString(totals.discountAmount),
        taxAmount: toMoneyString(totals.taxAmount),
        totalAmount: toMoneyString(totals.totalAmount),
        amountPaid: toMoneyString(amountPaid),
        balanceDue: toMoneyString(balanceDue.isNegative() ? "0" : balanceDue),
        terms: "Payment due within the stated period.",
        createdById: owner.id,
        items: {
          create: seed.items.map((item, position) => {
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
    });

    if (Number(amountPaid) > 0) {
      await prisma.payment.create({
        data: {
          organizationId: organization.id,
          invoiceId: invoice.id,
          amount: amountPaid,
          currency: "USD",
          paidAt: daysFrom(issueDate, Math.min(seed.dueInDays, 10)),
          method: "BANK_TRANSFER",
          reference: `TRF-${sequence}`,
          recordedById: accountant.id,
        },
      });
    }

    sequence += 1;
  }

  await prisma.organization.update({
    where: { id: organization.id },
    data: { nextInvoiceNumber: sequence },
  });

  const categoryByName = new Map(categories.map((category) => [category.name, category.id]));
  for (const expense of EXPENSES) {
    await prisma.expense.create({
      data: {
        organizationId: organization.id,
        categoryId: categoryByName.get(expense.category) ?? null,
        vendor: expense.vendor,
        amount: expense.amount,
        taxAmount: "0.00",
        currency: "USD",
        expenseDate: daysAgo(expense.daysAgo),
        paymentMethod: "CARD",
        createdById: owner.id,
      },
    });
  }

  console.log("Seed data created:");
  console.log(`  Organization: ${organization.name}`);
  console.log(`  ${clients.length} clients, ${INVOICES.length} invoices, ${EXPENSES.length} expenses`);
  console.log(`  Owner login:      owner@ledgercore.local / ${DEMO_PASSWORD}`);
  console.log(`  Accountant login: accountant@ledgercore.local / ${DEMO_PASSWORD}`);
  console.log(`  Viewer login:     viewer@ledgercore.local / ${DEMO_PASSWORD}`);
  console.log("  NOTE: demo passwords are for local development only.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
