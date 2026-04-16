import { prisma } from "@/lib/prisma";

/**
 * Audit log service — APPEND-ONLY by design.
 * 
 * Only `create` is exposed. No update/delete operations exist.
 * This enforces the security invariant that audit logs are immutable.
 */
export async function logAction(
  userId: string,
  action: string,
  entityType: string,
  entityId: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId,
      action,
      entityType,
      entityId,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      metadataJSON: (metadata ?? null) as any,
    },
  });
}
