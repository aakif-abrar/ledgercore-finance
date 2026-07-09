import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { recordPayment } from "@/lib/invoices/service";
import { paymentSchema } from "@/lib/validation/schemas";
import { errorResponse } from "@/lib/http/respond";

export async function GET() {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "payment:read");

    const payments = await prisma.payment.findMany({
      where: { organizationId: auth.organizationId },
      include: { invoice: { select: { invoiceNumber: true, client: { select: { name: true } } } } },
      orderBy: { paidAt: "desc" },
      take: 200,
    });

    return NextResponse.json(payments);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "payment:record");

    const input = paymentSchema.parse(await request.json());
    const payment = await recordPayment(auth.organizationId, auth.userId, input);

    return NextResponse.json(payment, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
