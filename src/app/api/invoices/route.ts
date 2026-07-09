import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { createInvoice, refreshOverdueInvoices } from "@/lib/invoices/service";
import { invoiceSchema } from "@/lib/validation/schemas";
import { errorResponse } from "@/lib/http/respond";
import type { InvoiceStatus } from "@prisma/client";

const STATUSES = ["DRAFT", "SENT", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID"];

export async function GET(request: Request) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "invoice:read");
    await refreshOverdueInvoices(auth.organizationId);

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const clientId = searchParams.get("clientId");
    const search = searchParams.get("search")?.trim();

    const invoices = await prisma.invoice.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(status && STATUSES.includes(status) ? { status: status as InvoiceStatus } : {}),
        ...(clientId ? { clientId } : {}),
        ...(search ? { invoiceNumber: { contains: search, mode: "insensitive" as const } } : {}),
      },
      include: { client: { select: { id: true, name: true, companyName: true } } },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(invoices);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "invoice:write");

    const input = invoiceSchema.parse(await request.json());
    const invoice = await createInvoice(auth.organizationId, auth.userId, auth.currency, input);

    return NextResponse.json(invoice, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
