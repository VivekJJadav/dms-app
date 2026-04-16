import { NextResponse } from "next/server";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import {
  getWorkflowTemplate,
  deleteWorkflowTemplate,
  WorkflowError,
} from "@/services/workflow.service";

// ─── GET /api/workflows/[id] ─────────────────────────────────────────────────

export const GET = withPermission("document.read", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id } = await context!.params;
    const template = await getWorkflowTemplate(id);
    return NextResponse.json({ success: true, data: template });
  } catch (error) {
    if (error instanceof WorkflowError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Get workflow error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});

// ─── DELETE /api/workflows/[id] ──────────────────────────────────────────────

export const DELETE = withPermission("workflow.manage", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id } = await context!.params;
    await deleteWorkflowTemplate(req.user.userId, id);
    return NextResponse.json({ success: true, data: { message: "Workflow deleted" } });
  } catch (error) {
    if (error instanceof WorkflowError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Delete workflow error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
