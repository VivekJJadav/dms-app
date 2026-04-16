import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { prisma } from "@/lib/prisma";

// ─── Validation ───────────────────────────────────────────────────────────────

const searchSchema = z.object({
  query: z.string().min(1).max(500),
  status: z.enum(["Draft", "Pending", "Approved", "Rejected", "Archived"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ─── GET /api/search ─────────────────────────────────────────────────────────

export const GET = withPermission("document.read", async (req: AuthenticatedRequest) => {
  try {
    const { searchParams } = new URL(req.url);
    const result = searchSchema.safeParse(Object.fromEntries(searchParams));

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Invalid search parameters", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { query, status, page, limit } = result.data;
    const skip = (page - 1) * limit;

    // Build where clause — search title + fullTextContent of latest version
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {
      ownerId: req.user.userId,
      OR: [
        { title: { contains: query, mode: "insensitive" } },
        {
          versions: {
            some: {
              fullTextContent: { contains: query, mode: "insensitive" },
            },
          },
        },
      ],
    };

    if (status) {
      where.status = status;
    }

    const [documents, total] = await Promise.all([
      prisma.document.findMany({
        where,
        include: {
          owner: { select: { id: true, email: true } },
          currentBranch: { select: { id: true, name: true } },
        },
        orderBy: { updatedAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.document.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        documents,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error("Search error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
