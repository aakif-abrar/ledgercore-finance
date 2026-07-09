import type { Prisma, PrismaClient } from "@prisma/client";

type Client = PrismaClient | Prisma.TransactionClient;

interface AuditInput {
  organizationId: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeData?: Prisma.InputJsonValue;
  afterData?: Prisma.InputJsonValue;
}

/**
 * Records a mutation. Pass the transaction client when the audit entry must
 * commit or roll back with the change it describes.
 */
export async function recordAudit(client: Client, input: AuditInput): Promise<void> {
  await client.auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeData: input.beforeData,
      afterData: input.afterData,
    },
  });
}
