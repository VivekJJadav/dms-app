import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { approveStage, rejectStage, ApprovalError } from "@/services/approval.service";

const actionSchema = z.object({
  action: z.enum(["approve", "reject"]),
  comment: z.string().max(2000).optional(),
});

// ─── POST /api/approvals/[id] — Approve or reject a stage ───────────────────

export const POST = withPermission("document.approve", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id } = await context!.params;
    const body = await req.json();
    const result = actionSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { action, comment } = result.data;

    let data;
    if (action === "approve") {
      data = await approveStage(req.user.userId, req.user.roleId, id, comment);
    } else {
      data = await rejectStage(req.user.userId, req.user.roleId, id, comment);
    }

    return NextResponse.json({
      success: true,
      data: {
        message: action === "approve" ? "Stage approved" : "Stage rejected",
        ...data,
      },
    });
  } catch (error) {
    if (error instanceof ApprovalError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Approval action error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
