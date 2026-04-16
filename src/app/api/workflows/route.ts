import { NextResponse } from "next/server";
import { z } from "zod";
import { withPermission, type AuthenticatedRequest } from "@/middleware/rbac";
import { DOCUMENT_TYPES } from "@/lib/document-types";
import {
  createWorkflowTemplate,
  listWorkflowTemplates,
  WorkflowError,
} from "@/services/workflow.service";

// ─── Validation ───────────────────────────────────────────────────────────────

const createSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  documentType: z.enum(DOCUMENT_TYPES),
  stages: z
    .array(
      z.object({
        stageOrder: z.number().int().min(1),
        requiredRoleId: z.string().uuid(),
      })
    )
    .min(1, "At least one stage is required"),
});

// ─── GET /api/workflows — List templates ─────────────────────────────────────

export const GET = withPermission("document.read", async () => {
  try {
    const templates = await listWorkflowTemplates();
    return NextResponse.json({ success: true, data: templates });
  } catch (error) {
    console.error("List workflows error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});

// ─── POST /api/workflows — Create template ──────────────────────────────────

export const POST = withPermission("workflow.manage", async (req: AuthenticatedRequest) => {
  try {
    const body = await req.json();
    const result = createSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { name, description, documentType, stages } = result.data;
    const template = await createWorkflowTemplate(
      req.user.userId,
      name,
      description,
      documentType,
      stages
    );

    return NextResponse.json({ success: true, data: template }, { status: 201 });
  } catch (error) {
    if (error instanceof WorkflowError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Create workflow error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
});
