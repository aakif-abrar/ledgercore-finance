import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { errorResponse } from "@/lib/http/respond";

export async function GET(_request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "invoice:read");
    const { invoiceId } = await params;

    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, organizationId: auth.organizationId },
      include: {
        client: true,
        items: { orderBy: { position: "asc" } },
        payments: { orderBy: { paidAt: "desc" } },
      },
    });

    if (!invoice) {
      return NextResponse.json({ detail: "Invoice not found" }, { status: 404 });
    }
    return NextResponse.json(invoice);
  } catch (error) {
    return errorResponse(error);
  }
}
