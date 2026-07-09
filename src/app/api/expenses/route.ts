import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { recordAudit } from "@/lib/audit";
import { expenseSchema } from "@/lib/validation/schemas";
import { toMoneyString } from "@/lib/money";
import { errorResponse } from "@/lib/http/respond";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "expense:read");

    const { searchParams } = new URL(request.url);
    const vendor = searchParams.get("vendor")?.trim();
    const categoryId = searchParams.get("categoryId");

    const expenses = await prisma.expense.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(vendor ? { vendor: { contains: vendor, mode: "insensitive" as const } } : {}),
        ...(categoryId ? { categoryId } : {}),
      },
      include: { category: true },
      orderBy: { expenseDate: "desc" },
    });

    return NextResponse.json(expenses);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "expense:write");

    const input = expenseSchema.parse(await request.json());

    const expense = await prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          organizationId: auth.organizationId,
          categoryId: input.categoryId ?? null,
          vendor: input.vendor,
          description: input.description,
          amount: toMoneyString(input.amount),
          taxAmount: toMoneyString(input.taxAmount),
          currency: auth.currency,
          expenseDate: input.expenseDate,
          paymentMethod: input.paymentMethod,
          createdById: auth.userId,
        },
      });
      await recordAudit(tx, {
        organizationId: auth.organizationId,
        actorId: auth.userId,
        action: "expense.created",
        entityType: "Expense",
        entityId: created.id,
        afterData: { vendor: created.vendor, amount: created.amount.toFixed(2) },
      });
      return created;
    });

    return NextResponse.json(expense, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
