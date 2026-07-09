# LedgerCore Finance

Multi-tenant invoicing, expense tracking, payment recording, PDF generation, and financial analytics platform for small teams.

LedgerCore is a business operations tool. It is not a bank, an investment platform, or an accounting certification product, and it makes no regulatory claims.

## Why this project exists

Financial software is unforgiving about two things: arithmetic and authorization. This repository takes both seriously.

- **Money is never a float.** Every stored amount is a PostgreSQL `Decimal(14,2)`. All arithmetic runs through a single [money module](src/lib/money/index.ts) built on `decimal.js`, with half-up rounding.
- **Totals are recomputed on the server.** A total sent by the browser is ignored. The server recalculates subtotal, tax, discount, total, and balance from the line items inside the transaction that writes them.
- **Invoice numbers come from an atomic sequence,** not from counting rows, and a unique index on `(organizationId, invoiceNumber)` is the final guard.
- **Every mutation checks a named permission on the server.** The UI hides what a role cannot do, but that is a courtesy, not the control.

## Stack

Next.js App Router · TypeScript · Tailwind CSS · Prisma · PostgreSQL · Recharts · PDFKit · Zod · Vitest · Docker Compose

## Financial rules

Implemented in `src/lib/money` and covered by unit tests:

```
lineSubtotal = quantity × unitPrice
lineTax      = lineSubtotal × taxRate / 100
lineTotal    = lineSubtotal + lineTax

subtotal     = Σ lineSubtotal
taxAmount    = Σ lineTax
totalAmount  = subtotal − discount + taxAmount
balanceDue   = totalAmount − amountPaid        (never negative)
```

- The discount is an explicit fixed amount and may not exceed the subtotal.
- A payment must be positive and may not exceed the remaining balance. Credits and overpayments are deliberately out of scope.
- A `VOID` invoice cannot accept payments, and an invoice with recorded payments cannot be voided.
- Status is **derived** from `amountPaid` and the due date rather than mutated in place, so removing a payment from a `PAID` invoice correctly returns it to `PARTIALLY_PAID`, `SENT`, or `OVERDUE`.
- An invoice becomes `OVERDUE` only after its due date has fully elapsed with a balance outstanding.

## Roles

| Permission | OWNER | ADMIN | ACCOUNTANT | MEMBER | VIEWER |
| --- | :-: | :-: | :-: | :-: | :-: |
| Read everything | ✓ | ✓ | ✓ | ✓ | ✓ |
| Draft invoices, log expenses | ✓ | ✓ | ✓ | ✓ | |
| Manage clients | ✓ | ✓ | ✓ | | |
| Record and remove payments | ✓ | ✓ | ✓ | | |
| Void invoices | ✓ | ✓ | ✓ | | |
| Manage the team | ✓ | ✓ | | | |
| Manage organization ownership | ✓ | | | | |

Multi-tenancy is enforced by scoping every query to the signed-in organization.

## Running locally

```bash
cp .env.example .env    # set POSTGRES_PASSWORD and SESSION_SECRET
make up                 # builds the app image and starts PostgreSQL
make migrate            # applies migrations (database is published on :5433)
make seed               # creates the demo workspace
```

The app runs on <http://localhost:3000>.

The seed creates the fictional "Northwind Studio" workspace with four clients, six invoices across every status, and six expenses. It prints three accounts — `owner@`, `accountant@`, and `viewer@ledgercore.local` — and their shared demo password. These are local development credentials with no value against any other database.

## Development

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

CI runs all four against a real PostgreSQL service on every push and pull request.

## Features

- **Dashboard** — revenue and expenses this month, net cash, outstanding and overdue balances, invoice status distribution, a six-month revenue trend, and an expense breakdown by category. Revenue counts payments received, not invoices issued.
- **Clients** — search, create, and per-client outstanding balances. Clients with financial history are archived rather than deleted.
- **Invoices** — dynamic line items with per-line tax rates, a fixed discount, a live client-side total preview that the server always recomputes, draft → sent → paid lifecycle, record payment, void, duplicate into a new draft, PDF download, and a per-invoice audit history.
- **Payments** — recorded and removed inside a transaction that recalculates the invoice's balance and status.
- **Expenses** — categories with colours, vendor filtering, and a category breakdown chart.
- **Exports** — invoices as CSV, with spreadsheet formula injection neutralised, and invoices as PDF.
- **Audit log** — every create, send, void, payment, and expense records actor, action, and entity, written in the same transaction as the change it describes.

Team management and settings pages are not implemented; roles are assigned at registration (the creator becomes `OWNER`) and by the seed script.

## Documentation

- [docs/architecture.md](docs/architecture.md) — request flow, multi-tenancy, and the transaction boundaries
- [docs/money.md](docs/money.md) — the arithmetic rules and why they are written this way

## License

[MIT](LICENSE)
