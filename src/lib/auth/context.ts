import { prisma } from "@/lib/db/prisma";
import { readSession } from "@/lib/auth/session";
import type { Role } from "@/lib/permissions";

export interface AuthContext {
  userId: string;
  name: string;
  email: string;
  organizationId: string;
  organizationName: string;
  currency: string;
  role: Role;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("You are not signed in");
    this.name = "UnauthorizedError";
  }
}

/**
 * Resolves the signed-in user and the organization they act within.
 *
 * Every query in the app scopes by the organizationId returned here, which is
 * what keeps one tenant's records out of another tenant's responses.
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  const session = await readSession();
  if (!session) return null;

  const membership = await prisma.membership.findFirst({
    where: { userId: session.userId },
    orderBy: { createdAt: "asc" },
    include: { organization: true, user: true },
  });

  if (!membership) return null;

  return {
    userId: membership.userId,
    name: membership.user.name,
    email: membership.user.email,
    organizationId: membership.organizationId,
    organizationName: membership.organization.name,
    currency: membership.organization.defaultCurrency,
    role: membership.role,
  };
}

export async function requireAuthContext(): Promise<AuthContext> {
  const context = await getAuthContext();
  if (!context) throw new UnauthorizedError();
  return context;
}
