import { requireAuthContext } from "@/lib/auth/context";
import { buildDashboardSummary } from "@/lib/reports/summary";
import { refreshOverdueInvoices } from "@/lib/invoices/service";
import { formatMoney } from "@/lib/money";
import { Button, Card, CardTitle, EmptyState, PageHeader } from "@/components/ui";
import { ExpenseBreakdownChart, RevenueTrendChart } from "@/components/charts";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const auth = await requireAuthContext();
  await refreshOverdueInvoices(auth.organizationId);
  const summary = await buildDashboardSummary(auth.organizationId, auth.currency);

  return (
    <>
      <PageHeader
        title="Reports"
        description="Six-month cash view. Revenue counts payments received, not invoices issued."
        action={
          <a href="/api/export/invoices">
            <Button variant="secondary">Export invoices CSV</Button>
          </a>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-sm text-slate-500 dark:text-slate-400">Outstanding balance</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-50">
            {formatMoney(summary.outstandingBalance, summary.currency)}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500 dark:text-slate-400">Overdue balance</p>
          <p className="mt-1 text-2xl font-semibold text-rose-700 dark:text-rose-400">
            {formatMoney(summary.overdueBalance, summary.currency)}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500 dark:text-slate-400">Net cash this month</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-50">
            {formatMoney(summary.netCashThisMonth, summary.currency)}
          </p>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Revenue and expenses</CardTitle>
          <RevenueTrendChart data={summary.revenueTrend} />
        </Card>
        <Card>
          <CardTitle>Expenses by category</CardTitle>
          {summary.expenseBreakdown.length === 0 ? (
            <EmptyState title="No expenses recorded" description="Add an expense to see the breakdown." />
          ) : (
            <ExpenseBreakdownChart data={summary.expenseBreakdown} />
          )}
        </Card>
      </div>
    </>
  );
}
