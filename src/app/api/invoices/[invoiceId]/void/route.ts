import { NextResponse } from "next/server";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { voidInvoice } from "@/lib/invoices/service";
import { errorResponse } from "@/lib/http/respond";

export async function POST(_request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "invoice:void");
    const { invoiceId } = await params;
    return NextResponse.json(await voidInvoice(auth.organizationId, auth.userId, invoiceId));
  } catch (error) {
    return errorResponse(error);
  }
}
