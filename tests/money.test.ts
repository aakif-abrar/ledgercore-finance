import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import {
  MoneyError,
  assertPaymentIsApplicable,
  computeBalanceDue,
  computeInvoiceTotals,
  computeLine,
  currencyScale,
  deriveInvoiceStatus,
  formatMoney,
  round,
  sumPayments,
  toMoneyString,
} from "@/lib/money";

describe("round", () => {
  it("rounds half up, not half to even", () => {
    expect(round("0.005").toFixed(2)).toBe("0.01");
    expect(round("0.015").toFixed(2)).toBe("0.02");
    expect(round("2.345").toFixed(2)).toBe("2.35");
  });

  it("is exact where binary floating point is not", () => {
    // 0.1 + 0.2 === 0.30000000000000004 in IEEE 754.
    const sum = new Decimal("0.1").plus("0.2");
    expect(sum.toFixed(2)).toBe("0.30");
    expect(round(sum).equals(new Decimal("0.3"))).toBe(true);
  });

  it("rejects values that are not finite decimals", () => {
    expect(() => round("abc")).toThrow(MoneyError);
    expect(() => round(Number.POSITIVE_INFINITY)).toThrow(MoneyError);
    expect(() => round(Number.NaN)).toThrow(MoneyError);
  });
});

describe("currencyScale", () => {
  it("uses two decimal places by default", () => {
    expect(currencyScale("USD")).toBe(2);
    expect(currencyScale("eur")).toBe(2);
  });

  it("uses zero decimal places for currencies that have no minor unit", () => {
    expect(currencyScale("JPY")).toBe(0);
  });
});

describe("computeLine", () => {
  it("multiplies quantity by unit price", () => {
    const line = computeLine({ quantity: "3", unitPrice: "25.00" });
    expect(line.lineSubtotal.toFixed(2)).toBe("75.00");
    expect(line.lineTax.toFixed(2)).toBe("0.00");
    expect(line.lineTotal.toFixed(2)).toBe("75.00");
  });

  it("applies the tax rate as a percentage of the subtotal", () => {
    const line = computeLine({ quantity: "2", unitPrice: "100.00", taxRate: "17.5" });
    expect(line.lineSubtotal.toFixed(2)).toBe("200.00");
    expect(line.lineTax.toFixed(2)).toBe("35.00");
    expect(line.lineTotal.toFixed(2)).toBe("235.00");
  });

  it("supports fractional quantities", () => {
    const line = computeLine({ quantity: "1.5", unitPrice: "33.33" });
    expect(line.lineSubtotal.toFixed(2)).toBe("50.00");
  });

  it("rounds the tax on the rounded subtotal", () => {
    const line = computeLine({ quantity: "1", unitPrice: "0.05", taxRate: "10" });
    expect(line.lineSubtotal.toFixed(2)).toBe("0.05");
    expect(line.lineTax.toFixed(2)).toBe("0.01");
    expect(line.lineTotal.toFixed(2)).toBe("0.06");
  });

  it("rejects negative inputs", () => {
    expect(() => computeLine({ quantity: "-1", unitPrice: "10" })).toThrow(MoneyError);
    expect(() => computeLine({ quantity: "1", unitPrice: "-10" })).toThrow(MoneyError);
    expect(() => computeLine({ quantity: "1", unitPrice: "10", taxRate: "-5" })).toThrow(MoneyError);
  });
});

describe("computeInvoiceTotals", () => {
  const items = [
    { quantity: "2", unitPrice: "50.00", taxRate: "10" },
    { quantity: "1", unitPrice: "20.00", taxRate: "0" },
  ];

  it("sums line subtotals and line taxes", () => {
    const totals = computeInvoiceTotals(items);
    expect(totals.subtotal.toFixed(2)).toBe("120.00");
    expect(totals.taxAmount.toFixed(2)).toBe("10.00");
    expect(totals.totalAmount.toFixed(2)).toBe("130.00");
  });

  it("subtracts the discount from the subtotal before adding tax", () => {
    const totals = computeInvoiceTotals(items, "20.00");
    expect(totals.subtotal.toFixed(2)).toBe("120.00");
    expect(totals.discountAmount.toFixed(2)).toBe("20.00");
    // 120 - 20 + 10
    expect(totals.totalAmount.toFixed(2)).toBe("110.00");
  });

  it("rejects a discount larger than the subtotal", () => {
    expect(() => computeInvoiceTotals(items, "500.00")).toThrow(/exceed the invoice subtotal/);
  });

  it("rejects a negative discount", () => {
    expect(() => computeInvoiceTotals(items, "-5")).toThrow(MoneyError);
  });

  it("handles an accumulation of many small lines without drift", () => {
    const manyLines = Array.from({ length: 100 }, () => ({ quantity: "1", unitPrice: "0.10" }));
    const totals = computeInvoiceTotals(manyLines);
    expect(totals.subtotal.toFixed(2)).toBe("10.00");
  });
});

describe("balances and payments", () => {
  it("sums payments exactly", () => {
    expect(sumPayments(["10.10", "20.20", "0.70"]).toFixed(2)).toBe("31.00");
  });

  it("computes the balance due", () => {
    expect(computeBalanceDue("130.00", "30.00").toFixed(2)).toBe("100.00");
  });

  it("never reports a negative balance", () => {
    expect(computeBalanceDue("100.00", "150.00").toFixed(2)).toBe("0.00");
  });

  it("accepts a payment that exactly clears the balance", () => {
    expect(() => assertPaymentIsApplicable("100.00", "100.00")).not.toThrow();
  });

  it("rejects a payment larger than the balance", () => {
    expect(() => assertPaymentIsApplicable("100.01", "100.00")).toThrow(/exceed the remaining balance/);
  });

  it("rejects a zero or negative payment", () => {
    expect(() => assertPaymentIsApplicable("0", "100.00")).toThrow(/greater than zero/);
    expect(() => assertPaymentIsApplicable("-5", "100.00")).toThrow(/greater than zero/);
  });
});

describe("deriveInvoiceStatus", () => {
  const dueDate = new Date("2026-06-01");
  const beforeDue = new Date("2026-05-20");
  const afterDue = new Date("2026-06-10");

  it("keeps a void invoice void", () => {
    const status = deriveInvoiceStatus({
      currentStatus: "VOID",
      totalAmount: "100",
      amountPaid: "100",
      dueDate,
      asOf: afterDue,
    });
    expect(status).toBe("VOID");
  });

  it("keeps a draft invoice a draft even after the due date", () => {
    const status = deriveInvoiceStatus({
      currentStatus: "DRAFT",
      totalAmount: "100",
      amountPaid: "0",
      dueDate,
      asOf: afterDue,
    });
    expect(status).toBe("DRAFT");
  });

  it("is PAID once the full amount is settled", () => {
    const status = deriveInvoiceStatus({
      currentStatus: "SENT",
      totalAmount: "100.00",
      amountPaid: "100.00",
      dueDate,
      asOf: beforeDue,
    });
    expect(status).toBe("PAID");
  });

  it("is PARTIALLY_PAID when some but not all is settled", () => {
    const status = deriveInvoiceStatus({
      currentStatus: "SENT",
      totalAmount: "100.00",
      amountPaid: "40.00",
      dueDate,
      asOf: beforeDue,
    });
    expect(status).toBe("PARTIALLY_PAID");
  });

  it("is OVERDUE when unpaid and the due date has fully elapsed", () => {
    const status = deriveInvoiceStatus({
      currentStatus: "SENT",
      totalAmount: "100.00",
      amountPaid: "0",
      dueDate,
      asOf: afterDue,
    });
    expect(status).toBe("OVERDUE");
  });

  it("is not overdue on the due date itself", () => {
    const status = deriveInvoiceStatus({
      currentStatus: "SENT",
      totalAmount: "100.00",
      amountPaid: "0",
      dueDate,
      asOf: new Date("2026-06-01T09:00:00"),
    });
    expect(status).toBe("SENT");
  });

  it("returns a paid invoice to PARTIALLY_PAID when a payment is removed", () => {
    // The invoice was PAID; one of two payments is deleted, leaving 40 of 100.
    const status = deriveInvoiceStatus({
      currentStatus: "PAID",
      totalAmount: "100.00",
      amountPaid: "40.00",
      dueDate,
      asOf: beforeDue,
    });
    expect(status).toBe("PARTIALLY_PAID");
  });

  it("returns a paid invoice to OVERDUE when every payment is removed after the due date", () => {
    const status = deriveInvoiceStatus({
      currentStatus: "PAID",
      totalAmount: "100.00",
      amountPaid: "0",
      dueDate,
      asOf: afterDue,
    });
    expect(status).toBe("OVERDUE");
  });
});

describe("serialisation and display", () => {
  it("serialises to a fixed-scale string for the database", () => {
    expect(toMoneyString("7")).toBe("7.00");
    expect(toMoneyString("7.005")).toBe("7.01");
  });

  it("formats for display in the invoice currency", () => {
    expect(formatMoney("1234.5", "USD")).toBe("$1,234.50");
    expect(formatMoney("1234", "JPY")).toBe("¥1,234");
  });
});
