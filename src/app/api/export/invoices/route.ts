import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { toCsv } from "@/lib/csv";
import { errorResponse } from "@/lib/http/respond";

export async function GET() {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "invoice:read");

    const invoices = await prisma.invoice.findMany({
      where: { organizationId: auth.organizationId },
      include: { client: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });

    const csv = toCsv(
      ["invoice_number", "client", "status", "issue_date", "due_date", "currency", "total", "paid", "balance_due"],
      invoices.map((invoice) => [
        invoice.invoiceNumber,
        invoice.client.name,
        invoice.status,
        invoice.issueDate.toISOString().slice(0, 10),
        invoice.dueDate.toISOString().slice(0, 10),
        invoice.currency,
        invoice.totalAmount.toFixed(2),
        invoice.amountPaid.toFixed(2),
        invoice.balanceDue.toFixed(2),
      ]),
    );

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="invoices.csv"',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
