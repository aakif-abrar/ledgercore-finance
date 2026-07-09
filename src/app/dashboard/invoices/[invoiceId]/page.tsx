import { notFound } from "next/navigation";
import { requireAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import { Card, CardTitle, PageHeader, StatusBadge } from "@/components/ui";
import { InvoiceActions } from "@/components/invoices/invoice-actions";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const auth = await requireAuthContext();
  const { invoiceId } = await params;

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, organizationId: auth.organizationId },
    include: {
      client: true,
      items: { orderBy: { position: "asc" } },
      payments: { orderBy: { paidAt: "desc" } },
    },
  });

  if (!invoice) notFound();

  const auditEntries = await prisma.auditLog.findMany({
    where: { organizationId: auth.organizationId, entityType: "Invoice", entityId: invoice.id },
    include: { actor: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  const money = (value: string) => formatMoney(value, invoice.currency);

  return (
    <>
      <PageHeader
        title={invoice.invoiceNumber}
        description={`${invoice.client.companyName ?? invoice.client.name} · issued ${invoice.issueDate
          .toISOString()
          .slice(0, 10)} · due ${invoice.dueDate.toISOString().slice(0, 10)}`}
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <StatusBadge status={invoice.status} />
        <span className="text-sm text-slate-500 dark:text-slate-400">
          Balance due {money(invoice.balanceDue.toFixed(2))}
        </span>
      </div>

      <div className="mb-6">
        <InvoiceActions
          invoiceId={invoice.id}
          status={invoice.status}
          balanceDue={invoice.balanceDue.toFixed(2)}
          canWrite={can(auth.role, "invoice:write")}
          canVoid={can(auth.role, "invoice:void")}
          canRecordPayment={can(auth.role, "payment:record")}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle>Line items</CardTitle>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="py-2">Description</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit</th>
                <th className="py-2 text-right">Tax</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="py-2 text-slate-800 dark:text-slate-200">{item.description}</td>
                  <td className="py-2 text-right text-slate-600 dark:text-slate-400">{item.quantity.toString()}</td>
                  <td className="py-2 text-right text-slate-600 dark:text-slate-400">
                    {money(item.unitPrice.toFixed(2))}
                  </td>
                  <td className="py-2 text-right text-slate-600 dark:text-slate-400">
                    {money(item.lineTax.toFixed(2))}
                  </td>
                  <td className="py-2 text-right text-slate-800 dark:text-slate-200">
                    {money(item.lineTotal.toFixed(2))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Subtotal</dt>
              <dd>{money(invoice.subtotal.toFixed(2))}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Discount</dt>
              <dd>-{money(invoice.discountAmount.toFixed(2))}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Tax</dt>
              <dd>{money(invoice.taxAmount.toFixed(2))}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold dark:border-slate-700">
              <dt>Total</dt>
              <dd>{money(invoice.totalAmount.toFixed(2))}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Paid</dt>
              <dd>{money(invoice.amountPaid.toFixed(2))}</dd>
            </div>
            <div className="flex justify-between font-semibold">
              <dt>Balance due</dt>
              <dd>{money(invoice.balanceDue.toFixed(2))}</dd>
            </div>
          </dl>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardTitle>Payments</CardTitle>
            {invoice.payments.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No payments recorded.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {invoice.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400">
                      {payment.paidAt.toISOString().slice(0, 10)}
                    </span>
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {money(payment.amount.toFixed(2))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardTitle>Audit history</CardTitle>
            {auditEntries.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No recorded changes.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {auditEntries.map((entry) => (
                  <li key={entry.id}>
                    <p className="text-slate-800 dark:text-slate-200">{entry.action}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {entry.actor.name} · {entry.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
