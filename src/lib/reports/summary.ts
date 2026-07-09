import { prisma } from "@/lib/db/prisma";
import { sumPayments, toMoneyString } from "@/lib/money";

export interface DashboardSummary {
  currency: string;
  revenueThisMonth: string;
  expensesThisMonth: string;
  netCashThisMonth: string;
  outstandingBalance: string;
  overdueBalance: string;
  statusDistribution: { status: string; count: number }[];
  revenueTrend: { month: string; revenue: string; expenses: string }[];
  expenseBreakdown: { category: string; color: string; amount: string }[];
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Revenue is measured by payments received, not by invoices issued, so an
 * unpaid invoice never inflates the revenue figure.
 */
export async function buildDashboardSummary(organizationId: string, currency: string): Promise<DashboardSummary> {
  const now = new Date();
  const monthStart = startOfMonth(now);
  const trendStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [paymentsThisMonth, expensesThisMonth, openInvoices, statusGroups, trendPayments, trendExpenses, categories] =
    await Promise.all([
      prisma.payment.findMany({
        where: { organizationId, paidAt: { gte: monthStart } },
        select: { amount: true },
      }),
      prisma.expense.findMany({
        where: { organizationId, expenseDate: { gte: monthStart } },
        select: { amount: true },
      }),
      prisma.invoice.findMany({
        where: { organizationId, status: { in: ["SENT", "PARTIALLY_PAID", "OVERDUE"] } },
        select: { balanceDue: true, status: true },
      }),
      prisma.invoice.groupBy({
        by: ["status"],
        where: { organizationId },
        _count: { _all: true },
      }),
      prisma.payment.findMany({
        where: { organizationId, paidAt: { gte: trendStart } },
        select: { amount: true, paidAt: true },
      }),
      prisma.expense.findMany({
        where: { organizationId, expenseDate: { gte: trendStart } },
        select: { amount: true, expenseDate: true },
      }),
      prisma.expenseCategory.findMany({
        where: { organizationId },
        include: { expenses: { where: { expenseDate: { gte: trendStart } }, select: { amount: true } } },
      }),
    ]);

  const revenue = sumPayments(paymentsThisMonth.map((p) => p.amount.toFixed(2)));
  const expenses = sumPayments(expensesThisMonth.map((e) => e.amount.toFixed(2)));

  const outstanding = sumPayments(openInvoices.map((i) => i.balanceDue.toFixed(2)));
  const overdue = sumPayments(
    openInvoices.filter((i) => i.status === "OVERDUE").map((i) => i.balanceDue.toFixed(2)),
  );

  const months: string[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    months.push(monthKey(new Date(now.getFullYear(), now.getMonth() - offset, 1)));
  }

  const revenueTrend = months.map((month) => ({
    month,
    revenue: toMoneyString(
      sumPayments(trendPayments.filter((p) => monthKey(p.paidAt) === month).map((p) => p.amount.toFixed(2))),
    ),
    expenses: toMoneyString(
      sumPayments(trendExpenses.filter((e) => monthKey(e.expenseDate) === month).map((e) => e.amount.toFixed(2))),
    ),
  }));

  const expenseBreakdown = categories
    .map((category) => ({
      category: category.name,
      color: category.color,
      amount: toMoneyString(sumPayments(category.expenses.map((e) => e.amount.toFixed(2)))),
    }))
    .filter((entry) => Number(entry.amount) > 0);

  return {
    currency,
    revenueThisMonth: toMoneyString(revenue),
    expensesThisMonth: toMoneyString(expenses),
    netCashThisMonth: toMoneyString(revenue.minus(expenses)),
    outstandingBalance: toMoneyString(outstanding),
    overdueBalance: toMoneyString(overdue),
    statusDistribution: statusGroups.map((group) => ({ status: group.status, count: group._count._all })),
    revenueTrend,
    expenseBreakdown,
  };
}
