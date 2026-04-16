import { NextResponse } from "next/server";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import {
  getDocument,
  deleteDocument,
  DocumentError,
} from "@/services/document.service";

// ─── GET /api/documents/[id] — Get document details ─────────────────────────

export const GET = withPermission("document.read", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id } = await context!.params;
    const document = await getDocument(req.user.userId, req.user.roleId, req.user.roleName, id);

    return NextResponse.json(
      { success: true, data: document },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Get document error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});

// ─── DELETE /api/documents/[id] — Delete document ────────────────────────────

export const DELETE = withPermission("document.delete", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id } = await context!.params;
    await deleteDocument(req.user.userId, id);

    return NextResponse.json(
      { success: true, data: { message: "Document deleted" } },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Delete document error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
