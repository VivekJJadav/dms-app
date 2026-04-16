import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import {
  getVersionHistory,
  requestVersionUpload,
  confirmVersionUpload,
  DocumentError,
} from "@/services/document.service";

// ─── Validation ───────────────────────────────────────────────────────────────

const uploadRequestSchema = z.object({
  filename: z.string().min(1).max(255),
  contentType: z.string().min(1),
  fileSize: z.number().int().positive(),
});

const confirmVersionSchema = z.object({
  s3Key: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
  fullTextContent: z.string().optional(),
});

// ─── GET /api/documents/[id]/branches/[branchId]/versions — Version history ──

export const GET = withPermission("document.read", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id, branchId } = await context!.params;
    const versions = await getVersionHistory(req.user.userId, req.user.roleId, req.user.roleName, id, branchId);

    return NextResponse.json(
      { success: true, data: versions },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Get version history error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});

// ─── POST /api/documents/[id]/branches/[branchId]/versions ───────────────────
// Two-step: if body has `s3Key` → confirm. Otherwise → request upload URL.

export const POST = withPermission("document.update", async (req: AuthenticatedRequest, context?) => {
  try {
    const { id, branchId } = await context!.params;
    const body = await req.json();

    // If body contains s3Key, this is a confirm step
    if (body.s3Key) {
      const result = confirmVersionSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
          { status: 400 }
        );
      }

      const version = await confirmVersionUpload(
        req.user.userId,
        id,
        branchId,
        result.data.s3Key,
        result.data.metadata,
        result.data.fullTextContent
      );

      return NextResponse.json(
        { success: true, data: version },
        { status: 201 }
      );
    }

    // Otherwise, this is a request for an upload URL
    const result = uploadRequestSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { filename, contentType, fileSize } = result.data;
    const uploadResult = await requestVersionUpload(
      req.user.userId,
      id,
      branchId,
      filename,
      contentType,
      fileSize
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          uploadUrl: uploadResult.uploadUrl,
          s3Key: uploadResult.s3Key,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Version upload error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
