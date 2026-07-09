import Link from "next/link";
import { requireAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db/prisma";
import { buildDashboardSummary } from "@/lib/reports/summary";
import { refreshOverdueInvoices } from "@/lib/invoices/service";
import { formatMoney } from "@/lib/money";
import { Card, CardTitle, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ExpenseBreakdownChart, RevenueTrendChart } from "@/components/charts";

export const dynamic = "force-dynamic";

export default async function DashboardOverviewPage() {
  const auth = await requireAuthContext();
  await refreshOverdueInvoices(auth.organizationId);

  const [summary, recentInvoices, recentPayments] = await Promise.all([
    buildDashboardSummary(auth.organizationId, auth.currency),
    prisma.invoice.findMany({
      where: { organizationId: auth.organizationId },
      include: { client: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.payment.findMany({
      where: { organizationId: auth.organizationId },
      include: { invoice: { select: { invoiceNumber: true } } },
      orderBy: { paidAt: "desc" },
      take: 5,
    }),
  ]);

  const stats = [
    { label: "Revenue this month", value: summary.revenueThisMonth },
    { label: "Expenses this month", value: summary.expensesThisMonth },
    { label: "Net cash this month", value: summary.netCashThisMonth },
    { label: "Outstanding", value: summary.outstandingBalance },
    { label: "Overdue", value: summary.overdueBalance },
  ];

  return (
    <>
      <PageHeader title="Overview" description="Cash position, invoice status, and recent activity." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <p className="text-sm text-slate-500 dark:text-slate-400">{stat.label}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-50">
              {formatMoney(stat.value, summary.currency)}
            </p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Revenue and expenses, last six months</CardTitle>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Revenue counts payments received, not invoices issued.
          </p>
          <RevenueTrendChart data={summary.revenueTrend} />
        </Card>

        <Card>
          <CardTitle>Expenses by category</CardTitle>
          {summary.expenseBreakdown.length === 0 ? (
            <EmptyState title="No expenses recorded" description="Add an expense to see the category breakdown." />
          ) : (
            <ExpenseBreakdownChart data={summary.expenseBreakdown} />
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardTitle>Invoice status</CardTitle>
          {summary.statusDistribution.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No invoices yet.</p>
          ) : (
            <ul className="space-y-2">
              {summary.statusDistribution.map((entry) => (
                <li key={entry.status} className="flex items-center justify-between">
                  <StatusBadge status={entry.status} />
                  <span className="text-sm text-slate-600 dark:text-slate-400">{entry.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle>Recent invoices</CardTitle>
          {recentInvoices.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No invoices yet.</p>
          ) : (
            <ul className="space-y-2">
              {recentInvoices.map((invoice) => (
                <li key={invoice.id} className="flex items-center justify-between gap-2">
                  <Link
                    href={`/dashboard/invoices/${invoice.id}`}
                    className="text-sm font-medium text-teal-700 hover:underline dark:text-teal-300"
                  >
                    {invoice.invoiceNumber}
                  </Link>
                  <span className="truncate text-xs text-slate-500 dark:text-slate-400">{invoice.client.name}</span>
                  <span className="text-sm text-slate-600 dark:text-slate-400">
                    {formatMoney(invoice.totalAmount.toFixed(2), invoice.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle>Recent payments</CardTitle>
          {recentPayments.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No payments recorded yet.</p>
          ) : (
            <ul className="space-y-2">
              {recentPayments.map((payment) => (
                <li key={payment.id} className="flex items-center justify-between gap-2">
                  <span className="text-sm text-slate-700 dark:text-slate-300">{payment.invoice.invoiceNumber}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {payment.paidAt.toISOString().slice(0, 10)}
                  </span>
                  <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                    {formatMoney(payment.amount.toFixed(2), payment.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
