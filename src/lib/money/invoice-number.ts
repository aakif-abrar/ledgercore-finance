/**
 * Invoice numbering.
 *
 * The sequence lives in Organization.nextInvoiceNumber and is claimed with an
 * atomic increment inside the same transaction that writes the invoice. The
 * number is never derived by counting rows, because two concurrent requests
 * would then read the same count and collide.
 *
 * A unique index on (organizationId, invoiceNumber) is the final guard: if two
 * transactions somehow claim the same number, the second write fails rather
 * than silently duplicating.
 */

export const SEQUENCE_PADDING = 4;

export function formatInvoiceNumber(prefix: string, year: number, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error("Invoice sequence must be a positive integer");
  }
  return `${prefix}-${year}-${String(sequence).padStart(SEQUENCE_PADDING, "0")}`;
}
