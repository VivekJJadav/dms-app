import { NextResponse } from "next/server";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { downloadVersion, DocumentError } from "@/services/document.service";

// ─── GET /api/documents/download/[versionId] — Secure download ──────────────
//
// SECURITY:
//   - Requires `document.read` permission
//   - The s3Key is fetched from DB, NEVER from client input
//   - Returns only a short-lived signed URL (5 min expiry)
//   - Raw S3 key is never exposed

export const GET = withPermission("document.read", async (req: AuthenticatedRequest, context?) => {
  try {
    const { versionId } = await context!.params;
    const result = await downloadVersion(req.user.userId, req.user.roleId, req.user.roleName, versionId);

    return NextResponse.json(
      { success: true, data: result },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Download error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
