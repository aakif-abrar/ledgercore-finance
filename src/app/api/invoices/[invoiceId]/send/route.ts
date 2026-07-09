import { NextResponse } from "next/server";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { markInvoiceSent } from "@/lib/invoices/service";
import { errorResponse } from "@/lib/http/respond";

export async function POST(_request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "invoice:write");
    const { invoiceId } = await params;
    return NextResponse.json(await markInvoiceSent(auth.organizationId, auth.userId, invoiceId));
  } catch (error) {
    return errorResponse(error);
  }
}
