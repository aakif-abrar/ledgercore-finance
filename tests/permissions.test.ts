import { describe, expect, it } from "vitest";
import { ForbiddenError, assertCan, can, type Role } from "@/lib/permissions";

describe("permissions", () => {
  it("gives an OWNER every capability", () => {
    expect(can("OWNER", "organization:manage")).toBe(true);
    expect(can("OWNER", "invoice:void")).toBe(true);
    expect(can("OWNER", "payment:remove")).toBe(true);
  });

  it("stops an ADMIN from managing organization ownership", () => {
    expect(can("ADMIN", "team:manage")).toBe(true);
    expect(can("ADMIN", "organization:manage")).toBe(false);
  });

  it("lets an ACCOUNTANT manage financial records but not ownership", () => {
    expect(can("ACCOUNTANT", "payment:record")).toBe(true);
    expect(can("ACCOUNTANT", "invoice:void")).toBe(true);
    expect(can("ACCOUNTANT", "organization:manage")).toBe(false);
    expect(can("ACCOUNTANT", "team:manage")).toBe(false);
  });

  it("stops a MEMBER from voiding invoices or removing payments", () => {
    expect(can("MEMBER", "invoice:write")).toBe(true);
    expect(can("MEMBER", "expense:write")).toBe(true);
    expect(can("MEMBER", "invoice:void")).toBe(false);
    expect(can("MEMBER", "payment:remove")).toBe(false);
    expect(can("MEMBER", "payment:record")).toBe(false);
  });

  it("gives a VIEWER read access only", () => {
    expect(can("VIEWER", "invoice:read")).toBe(true);
    expect(can("VIEWER", "report:read")).toBe(true);
    expect(can("VIEWER", "invoice:write")).toBe(false);
    expect(can("VIEWER", "expense:write")).toBe(false);
  });

  it("never lets a lower role exceed a higher one", () => {
    const ladder: Role[] = ["VIEWER", "MEMBER", "ACCOUNTANT", "ADMIN", "OWNER"];
    const permissions = [
      "client:write",
      "invoice:void",
      "payment:remove",
      "team:manage",
      "organization:manage",
    ] as const;

    for (const permission of permissions) {
      let seenGranted = false;
      for (const role of ladder) {
        const granted = can(role, permission);
        if (granted) seenGranted = true;
        // Once a role is granted a permission, every higher role keeps it.
        if (seenGranted) expect(can(role, permission)).toBe(true);
      }
    }
  });

  it("assertCan throws ForbiddenError for a denied permission", () => {
    expect(() => assertCan("VIEWER", "invoice:write")).toThrow(ForbiddenError);
    expect(() => assertCan("OWNER", "invoice:write")).not.toThrow();
  });
});
