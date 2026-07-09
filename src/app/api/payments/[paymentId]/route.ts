import { NextResponse } from "next/server";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { removePayment } from "@/lib/invoices/service";
import { errorResponse } from "@/lib/http/respond";

export async function DELETE(_request: Request, { params }: { params: Promise<{ paymentId: string }> }) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "payment:remove");
    const { paymentId } = await params;

    await removePayment(auth.organizationId, auth.userId, paymentId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
