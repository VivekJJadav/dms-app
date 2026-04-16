import { NextResponse } from "next/server";
import { withAuth } from "@/middleware/rbac";
import { listRoles } from "@/services/workflow.service";

// ─── GET /api/roles — List all roles ─────────────────────────────────────────

export const GET = withAuth(async () => {
  try {
    const roles = await listRoles();
    return NextResponse.json({ success: true, data: roles });
  } catch (error) {
    console.error("List roles error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
