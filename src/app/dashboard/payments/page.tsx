import Link from "next/link";
import { requireAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db/prisma";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const auth = await requireAuthContext();

  const payments = await prisma.payment.findMany({
    where: { organizationId: auth.organizationId },
    include: {
      invoice: { select: { id: true, invoiceNumber: true, client: { select: { name: true } } } },
      recordedBy: { select: { name: true } },
    },
    orderBy: { paidAt: "desc" },
    take: 200,
  });

  return (
    <>
      <PageHeader
        title="Payments"
        description="Recording or removing a payment recalculates the invoice balance and status inside one transaction."
      />

      {payments.length === 0 ? (
        <EmptyState title="No payments" description="Record a payment from an invoice to see it here." />
      ) : (
        <Card className="p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Invoice</th>
                <th className="p-3">Client</th>
                <th className="p-3">Method</th>
                <th className="p-3">Recorded by</th>
                <th className="p-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="p-3 text-slate-600 dark:text-slate-400">
                    {payment.paidAt.toISOString().slice(0, 10)}
                  </td>
                  <td className="p-3">
                    <Link
                      href={`/dashboard/invoices/${payment.invoice.id}`}
                      className="font-medium text-teal-700 hover:underline dark:text-teal-300"
                    >
                      {payment.invoice.invoiceNumber}
                    </Link>
                  </td>
                  <td className="p-3 text-slate-600 dark:text-slate-400">{payment.invoice.client.name}</td>
                  <td className="p-3 text-slate-600 dark:text-slate-400">{payment.method.replace(/_/g, " ")}</td>
                  <td className="p-3 text-slate-600 dark:text-slate-400">{payment.recordedBy.name}</td>
                  <td className="p-3 text-right font-medium text-emerald-700 dark:text-emerald-400">
                    {formatMoney(payment.amount.toFixed(2), payment.currency)}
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
