import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { createBranch, DocumentError } from "@/services/document.service";

const createBranchSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9\-]+$/, "Branch name must be lowercase alphanumeric with hyphens"),
  fromVersionId: z.string().uuid().optional(),
});

// ─── POST /api/documents/[id]/branches — Create a new branch ────────────────

export const POST = withPermission("document.branch", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id } = await context!.params;
    const body = await req.json();
    const result = createBranchSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { name, fromVersionId } = result.data;
    const branch = await createBranch(req.user.userId, id, name, fromVersionId);

    return NextResponse.json(
      { success: true, data: branch },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Create branch error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
