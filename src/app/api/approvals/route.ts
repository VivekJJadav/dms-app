import { NextResponse } from "next/server";
import { withAuth, type AuthenticatedRequest } from "@/middleware/rbac";
import { getMyPendingApprovals } from "@/services/approval.service";

// ─── GET /api/approvals — My pending approvals ──────────────────────────────

export const GET = withAuth(async (req: AuthenticatedRequest) => {
  try {
    const approvals = await getMyPendingApprovals(req.user.userId, req.user.roleId);
    return NextResponse.json({ success: true, data: approvals });
  } catch (error) {
    console.error("Get approvals error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
