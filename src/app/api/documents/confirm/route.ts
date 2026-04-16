import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { confirmUpload, DocumentError } from "@/services/document.service";

const confirmSchema = z.object({
  documentId: z.string().uuid(),
  branchId: z.string().uuid(),
  s3Key: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
  fullTextContent: z.string().optional(),
});

// ─── POST /api/documents/confirm — Confirm upload, create version 1 ─────────

export const POST = withPermission("document.create", async (req: AuthenticatedRequest) => {
  try {
    const body = await req.json();
    const result = confirmSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { documentId, branchId, s3Key, metadata, fullTextContent } = result.data;

    const version = await confirmUpload(
      req.user.userId,
      documentId,
      branchId,
      s3Key,
      metadata,
      fullTextContent
    );

    return NextResponse.json(
      { success: true, data: version },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Confirm upload error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
