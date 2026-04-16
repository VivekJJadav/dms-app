import { prisma } from "@/lib/prisma";
import { logAction } from "./audit.service";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface StageInput {
  stageOrder: number;
  requiredRoleId: string;
}

// ─── Create Workflow Template ────────────────────────────────────────────────

export async function createWorkflowTemplate(
  userId: string,
  name: string,
  description: string | undefined,
  documentType: string,
  stages: StageInput[]
) {
  const existing = await prisma.workflowTemplate.findUnique({
    where: { documentType },
  });

  if (existing) {
    throw new WorkflowError(`A workflow is already assigned to ${documentType}.`, 409);
  }

  const template = await prisma.workflowTemplate.create({
    data: {
      name,
      description,
      documentType,
      stages: {
        create: stages.map((s) => ({
          stageOrder: s.stageOrder,
          requiredRoleId: s.requiredRoleId,
        })),
      },
    },
    include: {
      stages: {
        include: { requiredRole: { select: { id: true, name: true } } },
        orderBy: { stageOrder: "asc" },
      },
    },
  });

  await logAction(userId, "workflow.create", "WorkflowTemplate", template.id, {
    name,
    documentType,
    stageCount: stages.length,
  });

  return template;
}

// ─── List Workflow Templates ─────────────────────────────────────────────────

export async function listWorkflowTemplates() {
  return prisma.workflowTemplate.findMany({
    include: {
      stages: {
        include: { requiredRole: { select: { id: true, name: true } } },
        orderBy: { stageOrder: "asc" },
      },
      _count: { select: { documents: true } },
    },
    orderBy: { name: "asc" },
  });
}

// ─── Get Single Workflow ─────────────────────────────────────────────────────

export async function getWorkflowTemplate(id: string) {
  const template = await prisma.workflowTemplate.findUnique({
    where: { id },
    include: {
      stages: {
        include: { requiredRole: { select: { id: true, name: true } } },
        orderBy: { stageOrder: "asc" },
      },
      _count: { select: { documents: true } },
    },
  });

  if (!template) {
    throw new WorkflowError("Workflow template not found", 404);
  }

  return template;
}

// ─── Delete Workflow Template ────────────────────────────────────────────────

export async function deleteWorkflowTemplate(userId: string, id: string) {
  const template = await prisma.workflowTemplate.findUnique({
    where: { id },
    include: { _count: { select: { documents: true } } },
  });

  if (!template) {
    throw new WorkflowError("Workflow template not found", 404);
  }

  if (template._count.documents > 0) {
    throw new WorkflowError(
      "Cannot delete: this workflow is used by documents. Remove it from documents first.",
      409
    );
  }

  await prisma.workflowTemplate.delete({ where: { id } });

  await logAction(userId, "workflow.delete", "WorkflowTemplate", id, {
    name: template.name,
  });
}

// ─── List Roles (for stage assignment) ───────────────────────────────────────

export async function listRoles() {
  return prisma.role.findMany({
    select: { id: true, name: true, description: true },
    orderBy: { name: "asc" },
  });
}

// ─── Error ───────────────────────────────────────────────────────────────────

export class WorkflowError extends Error {
  public statusCode: number;
  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.name = "WorkflowError";
    this.statusCode = statusCode;
  }
}
