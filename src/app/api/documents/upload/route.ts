import { NextResponse } from "next/server";
import { withAuth, type AuthenticatedRequest } from "@/middleware/rbac";
import { parseDocumentS3Key } from "@/services/s3.service";
import { uploadObject, StorageError } from "@/services/s3.service";
import { assertDocumentBranchAccess, DocumentError } from "@/services/document.service";

// Max upload size: 50 MB
const MAX_UPLOAD_SIZE = 50 * 1024 * 1024;

// ─── POST /api/documents/upload — Server-side S3 upload proxy ────────────────
//
// Accepts the raw file bytes + s3Key + contentType as headers/body. This keeps
// the browser talking only to our app while centralizing storage error handling.

export const POST = withAuth(async (req: AuthenticatedRequest) => {
  try {
    const s3Key = req.headers.get("x-s3-key");
    const contentType = req.headers.get("x-content-type") || "application/octet-stream";

    if (!s3Key) {
      return NextResponse.json(
        { success: false, error: "Missing x-s3-key header" },
        { status: 400 }
      );
    }

    const parsedKey = parseDocumentS3Key(s3Key);
    if (!parsedKey) {
      return NextResponse.json(
        { success: false, error: "Invalid document storage key" },
        { status: 400 }
      );
    }

    await assertDocumentBranchAccess(
      req.user.userId,
      parsedKey.documentId,
      parsedKey.branchId
    );

    const body = await req.arrayBuffer();

    if (body.byteLength === 0) {
      return NextResponse.json(
        { success: false, error: "Empty file body" },
        { status: 400 }
      );
    }

    if (body.byteLength > MAX_UPLOAD_SIZE) {
      return NextResponse.json(
        { success: false, error: "File exceeds 50MB limit" },
        { status: 413 }
      );
    }

    await uploadObject(s3Key, Buffer.from(body), contentType);

    return NextResponse.json(
      { success: true, data: { message: "File uploaded to storage" } },
      { status: 200 }
    );
  } catch (error) {
    console.error("Upload proxy error:", error);

    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }

    if (error instanceof StorageError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: "Failed to upload file to storage" },
      { status: 500 }
    );
  }
});
