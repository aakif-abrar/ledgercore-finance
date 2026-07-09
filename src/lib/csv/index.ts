/**
 * Minimal RFC 4180 CSV writer.
 *
 * Fields are always quoted when they contain a comma, quote, or newline, and an
 * embedded quote is doubled. A leading =, +, -, or @ is prefixed with a single
 * quote so spreadsheet software does not evaluate the cell as a formula.
 */

const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

/** A plain number is safe to emit as-is, so "-50.00" stays numeric in the sheet. */
function isPlainNumber(text: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(text);
}

function escapeField(value: unknown): string {
  if (value === null || value === undefined) return "";

  let text = String(value);

  if (!isPlainNumber(text) && FORMULA_PREFIXES.some((prefix) => text.startsWith(prefix))) {
    text = `'${text}`;
  }

  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(escapeField).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeField).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}
