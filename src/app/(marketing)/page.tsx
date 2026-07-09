import Link from "next/link";

const capabilities = [
  {
    title: "Decimal-safe money",
    body: "Every stored amount is a database decimal. Line totals, tax, discounts, and balances are computed with decimal arithmetic, never with binary floating point.",
  },
  {
    title: "Server-side totals",
    body: "Invoice totals are recalculated on the server inside a transaction. A total supplied by the browser is ignored.",
  },
  {
    title: "Transaction-safe numbering",
    body: "Invoice numbers come from an atomically incremented sequence guarded by a unique index, not from counting rows.",
  },
  {
    title: "Multi-tenant and role-aware",
    body: "Every query is scoped to the signed-in organization, and every mutation checks a named permission on the server.",
  },
];

export default function LandingPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-20">
      <p className="text-sm font-semibold uppercase tracking-wide text-teal-600 dark:text-teal-400">LedgerCore</p>
      <h1 className="mt-3 text-4xl font-bold text-slate-900 dark:text-slate-50">
        Invoicing and expense tracking for small teams
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-600 dark:text-slate-400">
        Issue invoices, record payments, track expenses, and read the numbers back as cash-flow analytics. LedgerCore is
        a business operations tool, not a bank, an investment platform, or an accounting certification product.
      </p>

      <div className="mt-8 flex gap-3">
        <Link
          href="/register"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-500"
        >
          Create a workspace
        </Link>
        <Link
          href="/login"
          className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Sign in
        </Link>
      </div>

      <div className="mt-16 grid gap-6 sm:grid-cols-2">
        {capabilities.map((capability) => (
          <section key={capability.title}>
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">{capability.title}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{capability.body}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
