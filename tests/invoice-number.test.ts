import { describe, expect, it } from "vitest";
import { formatInvoiceNumber } from "@/lib/money/invoice-number";

describe("formatInvoiceNumber", () => {
  it("zero-pads the sequence to four digits", () => {
    expect(formatInvoiceNumber("INV", 2026, 1)).toBe("INV-2026-0001");
    expect(formatInvoiceNumber("INV", 2026, 42)).toBe("INV-2026-0042");
  });

  it("does not truncate a sequence beyond the padding width", () => {
    expect(formatInvoiceNumber("INV", 2026, 12345)).toBe("INV-2026-12345");
  });

  it("honours a custom organization prefix", () => {
    expect(formatInvoiceNumber("ACME", 2027, 7)).toBe("ACME-2027-0007");
  });

  it("rejects a non-positive or fractional sequence", () => {
    expect(() => formatInvoiceNumber("INV", 2026, 0)).toThrow();
    expect(() => formatInvoiceNumber("INV", 2026, -1)).toThrow();
    expect(() => formatInvoiceNumber("INV", 2026, 1.5)).toThrow();
  });
});
