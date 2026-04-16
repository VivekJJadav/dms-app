import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { restoreVersion, DocumentError } from "@/services/document.service";

const restoreSchema = z.object({
  sourceVersionId: z.string().uuid(),
});

// ─── POST /api/documents/[id]/branches/[branchId]/restore — Restore version ─

export const POST = withPermission("document.restore", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id, branchId } = await context!.params;
    const body = await req.json();
    const result = restoreSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const restored = await restoreVersion(
      req.user.userId,
      id,
      branchId,
      result.data.sourceVersionId
    );

    return NextResponse.json(
      { success: true, data: restored },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Restore version error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
