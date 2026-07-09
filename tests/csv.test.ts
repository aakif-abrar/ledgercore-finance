import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";

describe("toCsv", () => {
  it("writes a header row and data rows", () => {
    expect(toCsv(["a", "b"], [[1, 2]])).toBe("a,b\r\n1,2\r\n");
  });

  it("quotes fields containing a comma, quote, or newline", () => {
    expect(toCsv(["name"], [["Doe, John"]])).toContain('"Doe, John"');
    expect(toCsv(["q"], [['say "hi"']])).toContain('"say ""hi"""');
  });

  it("neutralises spreadsheet formula injection", () => {
    expect(toCsv(["x"], [["=SUM(A1:A2)"]])).toContain("'=SUM(A1:A2)");
    expect(toCsv(["x"], [["+1+1"]])).toContain("'+1+1");
    expect(toCsv(["x"], [["@import"]])).toContain("'@import");
  });

  it("leaves negative amounts numeric rather than escaping them", () => {
    expect(toCsv(["amount"], [["-50.00"]])).toBe("amount\r\n-50.00\r\n");
  });

  it("renders null and undefined as empty fields", () => {
    expect(toCsv(["a", "b"], [[null, undefined]])).toBe("a,b\r\n,\r\n");
  });
});
