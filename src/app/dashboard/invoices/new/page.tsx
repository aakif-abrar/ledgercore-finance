import { redirect } from "next/navigation";
import { requireAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/permissions";
import { EmptyState, PageHeader } from "@/components/ui";
import { InvoiceForm } from "@/components/invoices/invoice-form";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage() {
  const auth = await requireAuthContext();
  if (!can(auth.role, "invoice:write")) redirect("/dashboard/invoices");

  const clients = await prisma.client.findMany({
    where: { organizationId: auth.organizationId, status: "ACTIVE" },
    select: { id: true, name: true, companyName: true },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <PageHeader title="New invoice" description="The invoice is saved as a draft until you mark it as sent." />
      {clients.length === 0 ? (
        <EmptyState title="No active clients" description="Add a client before creating an invoice." />
      ) : (
        <InvoiceForm clients={clients} currency={auth.currency} />
      )}
    </>
  );
}
