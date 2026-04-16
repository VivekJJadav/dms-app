import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth, type AuthenticatedRequest } from "@/middleware/rbac";
import { prisma } from "@/lib/prisma";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ─── GET /api/user/activity — Recent audit logs for current user ─────────────

export const GET = withAuth(async (req: AuthenticatedRequest) => {
  try {
    const { searchParams } = new URL(req.url);
    const result = querySchema.safeParse(Object.fromEntries(searchParams));
    const limit = result.success ? result.data.limit : 20;

    const logs = await prisma.auditLog.findMany({
      where: { userId: req.user.userId },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, data: logs });
  } catch (error) {
    console.error("Activity log error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
