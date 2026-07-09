export type Role = "OWNER" | "ADMIN" | "ACCOUNTANT" | "MEMBER" | "VIEWER";

/**
 * Every mutation names a permission, and every permission names the roles that
 * hold it. Checks run on the server. The UI hides what a role cannot do, but
 * that is a courtesy, not the control.
 */
export type Permission =
  | "organization:manage"
  | "team:manage"
  | "client:read"
  | "client:write"
  | "invoice:read"
  | "invoice:write"
  | "invoice:void"
  | "payment:read"
  | "payment:record"
  | "payment:remove"
  | "expense:read"
  | "expense:write"
  | "report:read";

const READ_ONLY: Permission[] = ["client:read", "invoice:read", "payment:read", "expense:read", "report:read"];

const MEMBER_PERMISSIONS: Permission[] = [
  ...READ_ONLY,
  // A MEMBER may draft invoices and log expenses, but may not void an invoice
  // or remove a payment.
  "invoice:write",
  "expense:write",
];

const ACCOUNTANT_PERMISSIONS: Permission[] = [
  ...MEMBER_PERMISSIONS,
  "client:write",
  "invoice:void",
  "payment:record",
  "payment:remove",
];

const ADMIN_PERMISSIONS: Permission[] = [...ACCOUNTANT_PERMISSIONS, "team:manage"];

const OWNER_PERMISSIONS: Permission[] = [...ADMIN_PERMISSIONS, "organization:manage"];

const PERMISSIONS_BY_ROLE: Record<Role, Permission[]> = {
  VIEWER: READ_ONLY,
  MEMBER: MEMBER_PERMISSIONS,
  ACCOUNTANT: ACCOUNTANT_PERMISSIONS,
  ADMIN: ADMIN_PERMISSIONS,
  OWNER: OWNER_PERMISSIONS,
};

export function can(role: Role, permission: Permission): boolean {
  return PERMISSIONS_BY_ROLE[role].includes(permission);
}

export class ForbiddenError extends Error {
  constructor(permission: Permission) {
    super(`Your role does not allow: ${permission}`);
    this.name = "ForbiddenError";
  }
}

export function assertCan(role: Role, permission: Permission): void {
  if (!can(role, permission)) {
    throw new ForbiddenError(permission);
  }
}
