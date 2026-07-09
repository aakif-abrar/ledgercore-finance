import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { renderInvoicePdf } from "@/lib/pdf/invoice";
import { errorResponse } from "@/lib/http/respond";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "invoice:read");
    const { invoiceId } = await params;

    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, organizationId: auth.organizationId },
      include: { client: true, items: { orderBy: { position: "asc" } }, organization: true },
    });

    if (!invoice) {
      return NextResponse.json({ detail: "Invoice not found" }, { status: 404 });
    }

    const pdf = await renderInvoicePdf({
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      currency: invoice.currency,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      organizationName: invoice.organization.name,
      organizationAddress: invoice.organization.address,
      clientName: invoice.client.name,
      clientCompany: invoice.client.companyName,
      clientAddress: invoice.client.billingAddress,
      items: invoice.items.map((item) => ({
        description: item.description,
        quantity: item.quantity.toString(),
        unitPrice: item.unitPrice.toFixed(2),
        lineTotal: item.lineTotal.toFixed(2),
      })),
      subtotal: invoice.subtotal.toFixed(2),
      discountAmount: invoice.discountAmount.toFixed(2),
      taxAmount: invoice.taxAmount.toFixed(2),
      totalAmount: invoice.totalAmount.toFixed(2),
      amountPaid: invoice.amountPaid.toFixed(2),
      balanceDue: invoice.balanceDue.toFixed(2),
      notes: invoice.notes,
      terms: invoice.terms,
    });

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.pdf"`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
