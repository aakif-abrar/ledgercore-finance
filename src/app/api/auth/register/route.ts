import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { registerSchema } from "@/lib/validation/schemas";
import { errorResponse } from "@/lib/http/respond";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export async function POST(request: Request) {
  try {
    const input = registerSchema.parse(await request.json());

    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      return NextResponse.json({ detail: "An account with that email already exists" }, { status: 409 });
    }

    const baseSlug = slugify(input.organizationName) || "workspace";
    let slug = baseSlug;
    for (let attempt = 1; await prisma.organization.findUnique({ where: { slug } }); attempt += 1) {
      slug = `${baseSlug}-${attempt}`;
    }

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { name: input.name, email: input.email, passwordHash: await hashPassword(input.password) },
      });
      const organization = await tx.organization.create({
        data: { name: input.organizationName, slug },
      });
      // The account that creates an organization owns it.
      await tx.membership.create({
        data: { organizationId: organization.id, userId: created.id, role: "OWNER" },
      });
      await tx.expenseCategory.createMany({
        data: [
          { organizationId: organization.id, name: "Software", color: "#0891b2" },
          { organizationId: organization.id, name: "Travel", color: "#f59e0b" },
          { organizationId: organization.id, name: "Office", color: "#8b5cf6" },
        ],
      });
      return created;
    });

    await createSession(user.id);
    return NextResponse.json({ id: user.id, name: user.name, email: user.email }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
