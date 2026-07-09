import { requireAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import { sumPayments } from "@/lib/money";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { NewClientForm } from "@/components/clients/new-client-form";

export const dynamic = "force-dynamic";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ search?: string }> }) {
  const auth = await requireAuthContext();
  const { search } = await searchParams;

  const clients = await prisma.client.findMany({
    where: {
      organizationId: auth.organizationId,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { companyName: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    include: { invoices: { select: { balanceDue: true, status: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <PageHeader
        title="Clients"
        description="A client with invoices is archived rather than deleted, so its financial history survives."
      />

      {can(auth.role, "client:write") && <NewClientForm />}

      <form className="mb-4" action="/dashboard/clients">
        <input
          name="search"
          defaultValue={search}
          placeholder="Search by name or company"
          className="w-full max-w-sm rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
      </form>

      {clients.length === 0 ? (
        <EmptyState
          title="No clients found"
          description={search ? "No client matches that search." : "Add your first client to start invoicing."}
        />
      ) : (
        <Card className="p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="p-3">Name</th>
                <th className="p-3">Company</th>
                <th className="p-3">Email</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => {
                const outstanding = sumPayments(
                  client.invoices
                    .filter((invoice) => invoice.status !== "VOID" && invoice.status !== "DRAFT")
                    .map((invoice) => invoice.balanceDue.toFixed(2)),
                );
                return (
                  <tr key={client.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <td className="p-3 font-medium text-slate-900 dark:text-slate-100">{client.name}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-400">{client.companyName ?? "—"}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-400">{client.email ?? "—"}</td>
                    <td className="p-3">
                      <StatusBadge status={client.status} />
                    </td>
                    <td className="p-3 text-right text-slate-700 dark:text-slate-300">
                      {formatMoney(outstanding, auth.currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
