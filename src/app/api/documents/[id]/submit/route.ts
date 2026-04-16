import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { submitForApproval, getApprovalProgress, ApprovalError } from "@/services/approval.service";

const submitSchema = z.object({
  workflowTemplateId: z.string().uuid().optional(),
});

// ─── POST /api/documents/[id]/submit — Submit for approval ──────────────────

export const POST = withPermission("document.update", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id } = await context!.params;
    let body: unknown = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const result = submitSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    await submitForApproval(req.user.userId, id, result.data.workflowTemplateId);

    return NextResponse.json({ success: true, data: { message: "Document submitted for approval" } }, { status: 200 });
  } catch (error) {
    if (error instanceof ApprovalError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Submit for approval error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});

// ─── GET /api/documents/[id]/submit — Get approval progress ─────────────────

export const GET = withPermission("document.read", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id } = await context!.params;
    const progress = await getApprovalProgress(req.user.userId, req.user.roleId, req.user.roleName, id);

    return NextResponse.json({ success: true, data: progress });
  } catch (error) {
    if (error instanceof ApprovalError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Get approval progress error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
