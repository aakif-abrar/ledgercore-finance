import Decimal from "decimal.js";

/**
 * Money arithmetic for LedgerCore.
 *
 * Every stored financial value is a database Decimal. Nothing in this module
 * touches binary floating point: inputs arrive as strings, integers, or Decimal
 * instances, and all arithmetic happens in decimal.js.
 *
 * Rounding is half-up, the convention users expect on an invoice.
 */

Decimal.set({ rounding: Decimal.ROUND_HALF_UP, precision: 34 });

export type MoneyInput = string | number | Decimal;

/** Number of decimal places a currency is stored and displayed with. */
const DEFAULT_SCALE = 2;

const ZERO_DECIMALS = new Set(["JPY", "KRW", "VND", "CLP", "ISK"]);

export function currencyScale(currency: string): number {
  return ZERO_DECIMALS.has(currency.toUpperCase()) ? 0 : DEFAULT_SCALE;
}

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

/** Parses any accepted input into a Decimal, rejecting NaN, Infinity, and junk. */
export function toDecimal(value: MoneyInput): Decimal {
  let decimal: Decimal;
  try {
    decimal = value instanceof Decimal ? value : new Decimal(String(value).trim());
  } catch {
    // decimal.js raises its own DecimalError on unparseable input.
    throw new MoneyError(`Not a finite decimal value: ${String(value)}`);
  }

  if (!decimal.isFinite()) {
    throw new MoneyError(`Not a finite decimal value: ${String(value)}`);
  }
  return decimal;
}

/** Rounds to the currency's scale, half-up. */
export function round(value: MoneyInput, scale: number = DEFAULT_SCALE): Decimal {
  return toDecimal(value).toDecimalPlaces(scale, Decimal.ROUND_HALF_UP);
}

/** Serialises a Decimal for Prisma and for JSON responses. */
export function toMoneyString(value: MoneyInput, scale: number = DEFAULT_SCALE): string {
  return round(value, scale).toFixed(scale);
}

export function isNegative(value: MoneyInput): boolean {
  return toDecimal(value).isNegative();
}

// --------------------------------------------------------------------- lines

export interface LineInput {
  quantity: MoneyInput;
  unitPrice: MoneyInput;
  /** Percentage, e.g. 17.5 means 17.5%. */
  taxRate?: MoneyInput;
}

export interface LineTotals {
  lineSubtotal: Decimal;
  lineTax: Decimal;
  lineTotal: Decimal;
}

/**
 * lineSubtotal = quantity x unitPrice
 * lineTax      = lineSubtotal x taxRate / 100
 * lineTotal    = lineSubtotal + lineTax
 *
 * The subtotal is rounded before tax is applied, so the stored tax always
 * matches what a reader would compute from the stored subtotal.
 */
export function computeLine(line: LineInput, scale: number = DEFAULT_SCALE): LineTotals {
  const quantity = toDecimal(line.quantity);
  const unitPrice = toDecimal(line.unitPrice);
  const taxRate = toDecimal(line.taxRate ?? 0);

  if (quantity.isNegative()) throw new MoneyError("Quantity cannot be negative");
  if (unitPrice.isNegative()) throw new MoneyError("Unit price cannot be negative");
  if (taxRate.isNegative()) throw new MoneyError("Tax rate cannot be negative");

  const lineSubtotal = round(quantity.times(unitPrice), scale);
  const lineTax = round(lineSubtotal.times(taxRate).dividedBy(100), scale);
  const lineTotal = round(lineSubtotal.plus(lineTax), scale);

  return { lineSubtotal, lineTax, lineTotal };
}

// ------------------------------------------------------------------ invoices

export interface InvoiceTotals {
  subtotal: Decimal;
  taxAmount: Decimal;
  discountAmount: Decimal;
  totalAmount: Decimal;
}

/**
 * subtotal = sum of line subtotals
 * tax      = sum of line taxes
 * total    = subtotal - discount + tax
 *
 * The discount is an explicit fixed amount. It may not exceed the subtotal, and
 * the total may never go negative.
 */
export function computeInvoiceTotals(
  lines: LineInput[],
  discountAmount: MoneyInput = 0,
  scale: number = DEFAULT_SCALE,
): InvoiceTotals {
  const discount = round(discountAmount, scale);
  if (discount.isNegative()) throw new MoneyError("Discount cannot be negative");

  let subtotal = new Decimal(0);
  let taxAmount = new Decimal(0);

  for (const line of lines) {
    const totals = computeLine(line, scale);
    subtotal = subtotal.plus(totals.lineSubtotal);
    taxAmount = taxAmount.plus(totals.lineTax);
  }

  subtotal = round(subtotal, scale);
  taxAmount = round(taxAmount, scale);

  if (discount.greaterThan(subtotal)) {
    throw new MoneyError("Discount cannot exceed the invoice subtotal");
  }

  const totalAmount = round(subtotal.minus(discount).plus(taxAmount), scale);
  if (totalAmount.isNegative()) {
    throw new MoneyError("Invoice total cannot be negative");
  }

  return { subtotal, taxAmount, discountAmount: discount, totalAmount };
}

// ------------------------------------------------------------------ payments

/** Sum of applied payments. */
export function sumPayments(amounts: MoneyInput[], scale: number = DEFAULT_SCALE): Decimal {
  return round(
    amounts.reduce<Decimal>((total, amount) => total.plus(toDecimal(amount)), new Decimal(0)),
    scale,
  );
}

/** balanceDue = total - amountPaid, never negative. */
export function computeBalanceDue(
  totalAmount: MoneyInput,
  amountPaid: MoneyInput,
  scale: number = DEFAULT_SCALE,
): Decimal {
  const balance = round(toDecimal(totalAmount).minus(toDecimal(amountPaid)), scale);
  return balance.isNegative() ? new Decimal(0) : balance;
}

/**
 * A payment must be positive and must not exceed the remaining balance.
 * Credits and overpayments are deliberately out of scope.
 */
export function assertPaymentIsApplicable(
  amount: MoneyInput,
  currentBalanceDue: MoneyInput,
  scale: number = DEFAULT_SCALE,
): void {
  const payment = round(amount, scale);
  const balance = round(currentBalanceDue, scale);

  if (payment.lessThanOrEqualTo(0)) {
    throw new MoneyError("Payment amount must be greater than zero");
  }
  if (payment.greaterThan(balance)) {
    throw new MoneyError("Payment cannot exceed the remaining balance");
  }
}

// -------------------------------------------------------------------- status

export type DerivableStatus = "DRAFT" | "SENT" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "VOID";

export interface StatusInput {
  currentStatus: DerivableStatus;
  totalAmount: MoneyInput;
  amountPaid: MoneyInput;
  dueDate: Date;
  asOf?: Date;
}

/**
 * Derives the status a non-void invoice should carry.
 *
 * VOID and DRAFT are terminal for this function: a void invoice never changes,
 * and a draft has not been issued, so it cannot be overdue or paid. Removing a
 * payment from a PAID invoice naturally returns it to PARTIALLY_PAID or SENT,
 * because the status is recomputed from amountPaid rather than mutated in place.
 */
export function deriveInvoiceStatus(input: StatusInput): DerivableStatus {
  if (input.currentStatus === "VOID") return "VOID";
  if (input.currentStatus === "DRAFT") return "DRAFT";

  const total = round(input.totalAmount);
  const paid = round(input.amountPaid);
  const asOf = input.asOf ?? new Date();

  if (paid.greaterThanOrEqualTo(total) && total.greaterThan(0)) return "PAID";
  if (paid.greaterThan(0)) return "PARTIALLY_PAID";
  if (endOfDay(input.dueDate) < asOf) return "OVERDUE";
  return "SENT";
}

/** An invoice is overdue only after its due date has fully elapsed. */
function endOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

// ------------------------------------------------------------------ display

/** Display only. The float conversion here never reaches storage. */
export function formatMoney(value: MoneyInput, currency: string): string {
  const scale = currencyScale(currency);
  const amount = round(value, scale);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: scale,
    maximumFractionDigits: scale,
  }).format(amount.toNumber());
}
