# Money

Every financial value in LedgerCore passes through `src/lib/money`. Nothing else is allowed to do
arithmetic on an amount.

## Why not floating point

IEEE 754 doubles cannot represent most decimal fractions exactly. The canonical demonstration:

```js
0.1 + 0.2 === 0.30000000000000004;
```

On a single line item that error is invisible. Summed across a hundred lines, applied to a tax rate,
and compared against a payment for equality, it produces an invoice that will not close: a balance of
`0.00000000000001` is not zero, so the invoice never reaches `PAID`.

LedgerCore therefore stores every amount as a PostgreSQL `Decimal(14, 2)` and computes with
`decimal.js`. Values cross the boundary as strings. The only place a `Number` appears is
`formatMoney`, which exists purely to hand a value to `Intl.NumberFormat` for display, and whose
result never returns to storage.

## Rounding

Rounding is **half-up** (`0.005` → `0.01`), which is what a person reading an invoice expects.
Banker's rounding would be defensible for statistical aggregates but surprises users on a line total.

Line subtotals are rounded **before** tax is applied, so the stored tax always equals what a reader
would compute from the stored subtotal. This keeps the printed invoice internally consistent, which
matters more than squeezing out a sub-cent of accuracy.

## The rules

```
lineSubtotal = round(quantity × unitPrice)
lineTax      = round(lineSubtotal × taxRate / 100)
lineTotal    = round(lineSubtotal + lineTax)

subtotal     = round(Σ lineSubtotal)
taxAmount    = round(Σ lineTax)
totalAmount  = round(subtotal − discountAmount + taxAmount)
balanceDue   = max(round(totalAmount − amountPaid), 0)
```

Guards, all enforced in the module and all unit-tested:

- quantity, unit price, and tax rate may not be negative;
- the discount may not be negative and may not exceed the subtotal;
- the invoice total may never be negative;
- a payment must be greater than zero;
- a payment may not exceed the remaining balance;
- the balance due never goes below zero.

Overpayments and credit notes are out of scope. Refusing the payment is the honest behaviour, rather
than silently storing a negative balance that no other part of the system knows how to interpret.

## Currency scale

Most currencies carry two decimal places. A few (JPY, KRW, VND, CLP, ISK) carry none. `currencyScale`
returns the right scale and every rounding call accepts it, so a ¥1,234 invoice is not stored as
¥1,234.00.

## Status derivation

Invoice status is **derived**, never mutated in place:

```
VOID   → VOID                                  (terminal)
DRAFT  → DRAFT                                 (not issued, so it cannot be paid or overdue)
paid ≥ total > 0                → PAID
paid > 0                        → PARTIALLY_PAID
due date fully elapsed          → OVERDUE
otherwise                       → SENT
```

This is why removing a payment behaves correctly. `recalculateInvoice` re-sums the surviving payments
and re-derives the status, so a `PAID` invoice that loses one of its two payments becomes
`PARTIALLY_PAID`, and one that loses its only payment becomes `SENT` or `OVERDUE` depending on the
date. Nothing has to remember to "undo" a status transition.

An invoice is overdue only once its due date has *fully* elapsed, so an invoice due today is `SENT`
at 09:00 and not yet overdue.

## Invoice numbering

`Organization.nextInvoiceNumber` is incremented atomically inside the same transaction that inserts
the invoice:

```ts
const org = await tx.organization.update({
  where: { id },
  data: { nextInvoiceNumber: { increment: 1 } },
  select: { invoicePrefix: true, nextInvoiceNumber: true },
});
const sequence = org.nextInvoiceNumber - 1; // the update returns the post-increment value
```

Two concurrent requests receive different sequence values because the increment happens in the
database, not in application memory. Deriving the next number by counting rows would let both
transactions read the same count and collide.

A unique index on `(organizationId, invoiceNumber)` is the last line of defence: if a number is ever
claimed twice, the second insert fails loudly instead of duplicating.

Because the sequence is per organization rather than per year, an invoice issued in January 2027 after
`INV-2026-0042` is numbered `INV-2027-0043`. Numbers stay unique and monotonic; they are not dense
within a calendar year.

## Server-side recomputation

The invoice form previews totals in the browser using this same module, so the user sees the figure
before submitting. That preview is never trusted. `createInvoice` recomputes every line and every
total from the submitted line items, and the Zod schema does not even accept a `totalAmount` field.
The preview and the stored value agree because they run the same code, not because the server took
the client's word.
