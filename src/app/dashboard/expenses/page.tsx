import { requireAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/permissions";
import { formatMoney, sumPayments } from "@/lib/money";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { NewExpenseForm } from "@/components/expenses/new-expense-form";

export const dynamic = "force-dynamic";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ vendor?: string }> }) {
  const auth = await requireAuthContext();
  const { vendor } = await searchParams;

  const [expenses, categories] = await Promise.all([
    prisma.expense.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(vendor ? { vendor: { contains: vendor, mode: "insensitive" as const } } : {}),
      },
      include: { category: true },
      orderBy: { expenseDate: "desc" },
    }),
    prisma.expenseCategory.findMany({
      where: { organizationId: auth.organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const total = sumPayments(expenses.map((expense) => expense.amount.toFixed(2)));

  return (
    <>
      <PageHeader
        title="Expenses"
        description={`${expenses.length} expenses totalling ${formatMoney(total, auth.currency)}.`}
      />

      {can(auth.role, "expense:write") && <NewExpenseForm categories={categories} />}

      <form className="mb-4" action="/dashboard/expenses">
        <input
          name="vendor"
          defaultValue={vendor}
          placeholder="Filter by vendor"
          className="w-full max-w-sm rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
      </form>

      {expenses.length === 0 ? (
        <EmptyState
          title="No expenses"
          description={vendor ? "No expense matches that vendor." : "Record your first expense."}
        />
      ) : (
        <Card className="p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Vendor</th>
                <th className="p-3">Category</th>
                <th className="p-3">Method</th>
                <th className="p-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="p-3 text-slate-600 dark:text-slate-400">
                    {expense.expenseDate.toISOString().slice(0, 10)}
                  </td>
                  <td className="p-3 font-medium text-slate-900 dark:text-slate-100">{expense.vendor}</td>
                  <td className="p-3">
                    {expense.category ? (
                      <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                        <span
                          aria-hidden
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: expense.category.color }}
                        />
                        {expense.category.name}
                      </span>
                    ) : (
                      <span className="text-slate-400">Uncategorised</span>
                    )}
                  </td>
                  <td className="p-3 text-slate-600 dark:text-slate-400">{expense.paymentMethod.replace(/_/g, " ")}</td>
                  <td className="p-3 text-right text-slate-800 dark:text-slate-200">
                    {formatMoney(expense.amount.toFixed(2), expense.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
