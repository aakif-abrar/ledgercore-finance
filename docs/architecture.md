# Architecture

## Shape

LedgerCore is a single Next.js application. Server Components read the database directly through
Prisma; mutations go through route handlers under `src/app/api`. There is no separate backend
service, because there is no second consumer of the API.

```
src/app/(marketing)   Public landing page
src/app/(auth)        Sign in, register
src/app/dashboard     Authenticated Server Components
src/app/api           Route handlers for every mutation
src/lib/money         All financial arithmetic
src/lib/invoices      Invoice, payment, and numbering services
src/lib/permissions   Role → permission table
src/lib/auth          Session cookie and request context
src/lib/audit         Audit log writer
src/lib/pdf           Invoice PDF renderer
src/lib/csv           RFC 4180 writer
prisma/               Schema, migrations, seed
```

## Authentication

Sessions are JWTs signed with `SESSION_SECRET` and carried in an `httpOnly`, `sameSite=lax` cookie.
`getAuthContext()` resolves the signed-in user together with the organization they act within, and
every query in the application scopes by that `organizationId`.

Login answers with the same message for an unknown email and a wrong password, so the endpoint does
not disclose which accounts exist. Passwords are bcrypt hashes at cost 12.

## Authorization

`src/lib/permissions` maps each role to a set of named permissions. Every mutating route calls
`assertCan(role, permission)` before touching the database, and `assertCan` throws `ForbiddenError`,
which `errorResponse` turns into a 403.

Server Components use the same table via `can()` to decide whether to render an action. That is a
presentation decision only. Removing the check from the UI would change nothing about what the server
accepts.

## Multi-tenancy

There is no row-level security policy in the database. Isolation is enforced in application code: every
`findMany`, `findFirst`, `create`, and `update` includes `organizationId` from the auth context, and
lookups by id use `findFirst({ where: { id, organizationId } })` rather than `findUnique({ where: { id } })`.
That distinction is deliberate — `findUnique` by id alone would happily return another tenant's invoice.

## Transaction boundaries

Three operations must be atomic, and each runs inside `prisma.$transaction`:

**Creating an invoice.** The number is claimed with an atomic increment, the invoice and its line
items are inserted, and the audit entry is written. If any step fails, the sequence increment rolls
back with it and no number is burned.

**Recording a payment.** The invoice is re-read inside the transaction, the payment is validated
against the current balance, the payment row is inserted, the invoice's `amountPaid`, `balanceDue`,
and `status` are recalculated from the surviving payments, and the audit entry is written.

**Removing a payment.** The same recalculation runs in reverse. Because status is derived rather than
mutated, no explicit "un-pay" transition is needed.

**Voiding an invoice.** The payment count is checked *inside* the transaction, so a payment cannot be
recorded between the check and the void.

## Overdue invoices

Overdue status is not a background job. `refreshOverdueInvoices` runs a single `updateMany` when an
invoice list, the dashboard, or a report is loaded, promoting `SENT` invoices whose due date has
passed and whose balance is above zero. It is idempotent and cheap.

## Audit log

`recordAudit` accepts the transaction client, so an audit entry commits or rolls back with the change
it describes. It records the actor, the action, the entity type and id, and a JSON before/after
snapshot where one is meaningful. The invoice detail page renders the entries for that invoice.

## Exports

The CSV writer quotes any field containing a comma, quote, or newline, and doubles embedded quotes.
A field beginning with `=`, `+`, `-`, or `@` is prefixed with a single quote so spreadsheet software
does not evaluate it as a formula — except where the field is a plain number, so `-50.00` stays a
number rather than becoming text.

PDFs are rendered with PDFKit in the Node.js runtime and streamed to a buffer. No headless browser is
involved.
