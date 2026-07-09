import { NextResponse } from "next/server";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { duplicateInvoice } from "@/lib/invoices/service";
import { errorResponse } from "@/lib/http/respond";

export async function POST(_request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "invoice:write");
    const { invoiceId } = await params;
    const draft = await duplicateInvoice(auth.organizationId, auth.userId, auth.currency, invoiceId);
    return NextResponse.json(draft, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
