import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { DOCUMENT_TYPES } from "@/lib/document-types";
import {
  createDocument,
  listDocuments,
  DocumentError,
} from "@/services/document.service";

// ─── Validation ───────────────────────────────────────────────────────────────

const createDocumentSchema = z.object({
  title: z.string().min(1).max(500),
  documentType: z.enum(DOCUMENT_TYPES),
  filename: z.string().min(1).max(255),
  contentType: z.string().min(1),
  fileSize: z.number().int().positive(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  ownerId: z.string().uuid().optional(),
  status: z.enum(["Draft", "Pending", "Approved", "Rejected", "Archived"]).optional(),
});

// ─── POST /api/documents — Create document + get upload URL ──────────────────

export const POST = withPermission("document.create", async (req: AuthenticatedRequest) => {
  try {
    const body = await req.json();
    const result = createDocumentSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { title, documentType, filename, contentType, fileSize } = result.data;

    const doc = await createDocument(
      req.user.userId,
      title,
      documentType,
      filename,
      contentType,
      fileSize
    );

    // Return upload URL and IDs — s3Key is included here only for the
    // client to pass back in the confirm step. It is NOT the raw bucket URL.
    return NextResponse.json(
      {
        success: true,
        data: {
          uploadUrl: doc.uploadUrl,
          documentId: doc.documentId,
          branchId: doc.branchId,
          s3Key: doc.s3Key, // Needed by client for confirm step only
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof DocumentError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Create document error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});

// ─── GET /api/documents — List documents ─────────────────────────────────────

export const GET = withPermission("document.read", async (req: AuthenticatedRequest) => {
  try {
    const { searchParams } = new URL(req.url);
    const query = listQuerySchema.safeParse(Object.fromEntries(searchParams));

    if (!query.success) {
      return NextResponse.json(
        { success: false, error: "Invalid query parameters" },
        { status: 400 }
      );
    }

    const { page, limit, ownerId, status } = query.data;
    const result = await listDocuments(req.user.userId, page, limit, { ownerId, status });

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
    console.error("List documents error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
