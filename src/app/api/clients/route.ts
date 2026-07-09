import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuthContext } from "@/lib/auth/context";
import { assertCan } from "@/lib/permissions";
import { recordAudit } from "@/lib/audit";
import { clientSchema } from "@/lib/validation/schemas";
import { errorResponse } from "@/lib/http/respond";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "client:read");

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status");

    const clients = await prisma.client.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(status === "ACTIVE" || status === "ARCHIVED" ? { status } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" as const } },
                { companyName: { contains: search, mode: "insensitive" as const } },
                { email: { contains: search, mode: "insensitive" as const } },
              ],
            }
          : {}),
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json(clients);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    assertCan(auth.role, "client:write");

    const input = clientSchema.parse(await request.json());
    const client = await prisma.$transaction(async (tx) => {
      const created = await tx.client.create({ data: { ...input, organizationId: auth.organizationId } });
      await recordAudit(tx, {
        organizationId: auth.organizationId,
        actorId: auth.userId,
        action: "client.created",
        entityType: "Client",
        entityId: created.id,
        afterData: { name: created.name },
      });
      return created;
    });

    return NextResponse.json(client, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
