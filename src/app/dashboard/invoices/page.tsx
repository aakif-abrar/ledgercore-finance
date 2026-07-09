import Link from "next/link";
import { requireAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/permissions";
import { refreshOverdueInvoices } from "@/lib/invoices/service";
import { formatMoney } from "@/lib/money";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import type { InvoiceStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const STATUSES: InvoiceStatus[] = ["DRAFT", "SENT", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID"];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const auth = await requireAuthContext();
  await refreshOverdueInvoices(auth.organizationId);
  const { status } = await searchParams;

  const invoices = await prisma.invoice.findMany({
    where: {
      organizationId: auth.organizationId,
      ...(status && STATUSES.includes(status as InvoiceStatus) ? { status: status as InvoiceStatus } : {}),
    },
    include: { client: { select: { name: true, companyName: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <PageHeader
        title="Invoices"
        description="Totals are recalculated on the server; numbers come from an atomic sequence."
        action={
          <div className="flex gap-2">
            <a href="/api/export/invoices">
              <Button variant="secondary">Export CSV</Button>
            </a>
            {can(auth.role, "invoice:write") && (
              <Link href="/dashboard/invoices/new">
                <Button>New invoice</Button>
              </Link>
            )}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Link
          href="/dashboard/invoices"
          className="rounded-full border border-slate-300 px-3 py-1 text-xs dark:border-slate-700"
        >
          All
        </Link>
        {STATUSES.map((option) => (
          <Link
            key={option}
            href={`/dashboard/invoices?status=${option}`}
            className="rounded-full border border-slate-300 px-3 py-1 text-xs dark:border-slate-700"
          >
            {option.replace(/_/g, " ")}
          </Link>
        ))}
      </div>

      {invoices.length === 0 ? (
        <EmptyState title="No invoices" description="Create your first invoice to get started." />
      ) : (
        <Card className="p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="p-3">Number</th>
                <th className="p-3">Client</th>
                <th className="p-3">Status</th>
                <th className="p-3">Due</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3 text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="p-3">
                    <Link
                      href={`/dashboard/invoices/${invoice.id}`}
                      className="font-medium text-teal-700 hover:underline dark:text-teal-300"
                    >
                      {invoice.invoiceNumber}
                    </Link>
                  </td>
                  <td className="p-3 text-slate-600 dark:text-slate-400">
                    {invoice.client.companyName ?? invoice.client.name}
                  </td>
                  <td className="p-3">
                    <StatusBadge status={invoice.status} />
                  </td>
                  <td className="p-3 text-slate-600 dark:text-slate-400">
                    {invoice.dueDate.toISOString().slice(0, 10)}
                  </td>
                  <td className="p-3 text-right text-slate-700 dark:text-slate-300">
                    {formatMoney(invoice.totalAmount.toFixed(2), invoice.currency)}
                  </td>
                  <td className="p-3 text-right text-slate-700 dark:text-slate-300">
                    {formatMoney(invoice.balanceDue.toFixed(2), invoice.currency)}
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
