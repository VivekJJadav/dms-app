import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { logAction } from "./audit.service";

// Re-use Prisma's transaction client type
type TxClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const MAX_TRANSACTION_RETRIES = 3;

function isRetryableTransactionError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2034" || error.code === "P2002")
  );
}

async function runApprovalTransaction<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < MAX_TRANSACTION_RETRIES; attempt++) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (attempt < MAX_TRANSACTION_RETRIES - 1 && isRetryableTransactionError(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new ApprovalError("Approval could not be completed safely. Please try again.", 409);
}

// ─── Submit for Approval ─────────────────────────────────────────────────────

export async function submitForApproval(
  userId: string,
  documentId: string,
  workflowTemplateId?: string
) {
  const result = await runApprovalTransaction(async (tx: TxClient) => {
    // 1. Validate document exists, is Draft, and user owns it
    const document = await tx.document.findUnique({
      where: { id: documentId },
      include: {
        versions: { take: 1 },
      },
    });

    if (!document) throw new ApprovalError("Document not found", 404);
    if (document.ownerId !== userId) throw new ApprovalError("Access denied: you do not own this document", 403);
    if (document.status !== "Draft" && document.status !== "Rejected") {
      throw new ApprovalError(`Document must be in Draft or Rejected status to submit (current: ${document.status})`, 400);
    }
    if (document.versions.length === 0) {
      throw new ApprovalError("Document must have at least one version before submission", 400);
    }
    if (!document.currentBranchId) {
      throw new ApprovalError("Document has no active branch", 400);
    }

    const resolvedWorkflowTemplateId = workflowTemplateId ?? document.workflowTemplateId;
    if (!resolvedWorkflowTemplateId) {
      throw new ApprovalError(
        document.documentType
          ? `No workflow is assigned to document type '${document.documentType}'.`
          : "No workflow is assigned to this document.",
        400
      );
    }

    // 2. Validate workflow template and get stages
    const template = await tx.workflowTemplate.findUnique({
      where: { id: resolvedWorkflowTemplateId },
      include: {
        stages: { orderBy: { stageOrder: "asc" } },
      },
    });

    if (!template) throw new ApprovalError("Workflow template not found", 404);
    if (template.stages.length === 0) throw new ApprovalError("Workflow has no stages", 400);

    // 3. Get the latest version on the current branch
    const latestVersion = await tx.documentVersion.findFirst({
      where: { documentId, branchId: document.currentBranchId },
      orderBy: { versionNumber: "desc" },
    });

    if (!latestVersion) throw new ApprovalError("No version found", 400);

    // 4. Clear any old approvals for this document version
    await tx.approval.deleteMany({
      where: { documentVersion: { documentId } },
    });

    // 5. Update document: attach workflow, set Pending
    await tx.document.update({
      where: { id: documentId },
      data: {
        workflowTemplateId: resolvedWorkflowTemplateId,
        status: "Pending",
        updatedAt: new Date(),
      },
    });

    // 6. Create Approval record for Stage 1
    const firstStage = template.stages[0];
    const approval = await tx.approval.create({
      data: {
        documentVersionId: latestVersion.id,
        stageId: firstStage.id,
        approvedBy: userId, // placeholder — will be updated when actually approved
        status: "Pending",
      },
    });

    return { approval, template, firstStage };
  });

  // Audit
  await logAction(userId, "document.submitted", "Document", documentId, {
    workflowTemplateId: result.template.id,
    workflowName: result.template.name,
    firstStageId: result.firstStage.id,
  });

  return result;
}

// ─── Approve Stage ───────────────────────────────────────────────────────────

export async function approveStage(
  userId: string,
  userRoleId: string,
  approvalId: string,
  comment?: string
) {
  const result = await runApprovalTransaction(async (tx: TxClient) => {
    // 1. Get the approval with stage, version, and document info
    const approval = await tx.approval.findUnique({
      where: { id: approvalId },
      include: {
        stage: {
          include: {
            workflowTemplate: {
              include: { stages: { orderBy: { stageOrder: "asc" } } },
            },
          },
        },
        documentVersion: {
          include: { document: true },
        },
      },
    });

    if (!approval) throw new ApprovalError("Approval not found", 404);
    if (approval.status !== "Pending") throw new ApprovalError("This stage has already been processed", 400);

  // 2. Verify user has the required role and is NOT the document owner
    if (userRoleId !== approval.stage.requiredRoleId) {
      throw new ApprovalError("Your role does not match the required role for this stage", 403);
    }
    if (approval.documentVersion.document.ownerId === userId) {
      throw new ApprovalError("Conflict of Interest: You cannot approve a document you uploaded.", 403);
    }

    // 3. Mark as approved
    const updated = await tx.approval.updateMany({
      where: { id: approvalId, status: "Pending" },
      data: {
        status: "Approved",
        approvedBy: userId,
        comment: comment || null,
      },
    });
    if (updated.count !== 1) {
      throw new ApprovalError("This stage has already been processed", 400);
    }

    // 4. Check if there's a next stage
    const allStages = approval.stage.workflowTemplate.stages;
    const currentIndex = allStages.findIndex((s) => s.id === approval.stageId);
    const nextStage = allStages[currentIndex + 1];

    const document = approval.documentVersion.document;

    if (nextStage) {
      // Create next stage approval
      await tx.approval.create({
        data: {
          documentVersionId: approval.documentVersionId,
          stageId: nextStage.id,
          approvedBy: userId, // placeholder
          status: "Pending",
        },
      });

      return { action: "advanced" as const, documentId: document.id, nextStageOrder: nextStage.stageOrder };
    } else {
      // Final stage — approve the document
      await tx.document.update({
        where: { id: document.id },
        data: { status: "Approved", updatedAt: new Date() },
      });

      return { action: "completed" as const, documentId: document.id };
    }
  });

  // Audit
  await logAction(userId, "document.stage_approved", "Approval", approvalId, {
    documentId: result.documentId,
    action: result.action,
    ...(result.action === "advanced" ? { nextStageOrder: result.nextStageOrder } : {}),
  });

  return result;
}

// ─── Reject Stage ────────────────────────────────────────────────────────────

export async function rejectStage(
  userId: string,
  userRoleId: string,
  approvalId: string,
  comment?: string
) {
  const result = await runApprovalTransaction(async (tx: TxClient) => {
    const approval = await tx.approval.findUnique({
      where: { id: approvalId },
      include: {
        stage: true,
        documentVersion: { include: { document: true } },
      },
    });

    if (!approval) throw new ApprovalError("Approval not found", 404);
    if (approval.status !== "Pending") throw new ApprovalError("This stage has already been processed", 400);

    // Verify role and verify user is NOT the document owner
    if (userRoleId !== approval.stage.requiredRoleId) {
      throw new ApprovalError("Your role does not match the required role for this stage", 403);
    }
    if (approval.documentVersion.document.ownerId === userId) {
      throw new ApprovalError("Conflict of Interest: You cannot reject a document you uploaded.", 403);
    }

    // Mark rejected
    const updated = await tx.approval.updateMany({
      where: { id: approvalId, status: "Pending" },
      data: {
        status: "Rejected",
        approvedBy: userId,
        comment: comment || null,
      },
    });
    if (updated.count !== 1) {
      throw new ApprovalError("This stage has already been processed", 400);
    }

    // Set document status to Rejected
    await tx.document.update({
      where: { id: approval.documentVersion.document.id },
      data: { status: "Rejected", updatedAt: new Date() },
    });

    return { documentId: approval.documentVersion.document.id };
  });

  await logAction(userId, "document.stage_rejected", "Approval", approvalId, {
    documentId: result.documentId,
    comment,
  });

  return result;
}

// ─── Get Approval Progress ───────────────────────────────────────────────────

export async function getApprovalProgress(
  userId: string,
  userRoleId: string,
  userRoleName: string,
  documentId: string
) {
  const ownedDocument = await prisma.document.findUnique({
    where: { id: documentId },
    select: { ownerId: true },
  });

  if (!ownedDocument) {
    throw new ApprovalError("Document not found", 404);
  }

  const hasPendingApproval = await prisma.approval.findFirst({
    where: {
      status: "Pending",
      stage: { requiredRoleId: userRoleId },
      documentVersion: { documentId },
    },
    select: { id: true },
  });

  if (ownedDocument.ownerId !== userId && userRoleName !== "Admin" && !hasPendingApproval) {
    throw new ApprovalError("Access denied: you do not have approval access to this document", 403);
  }

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: {
      workflowTemplateId: true,
      status: true,
      workflowTemplate: {
        include: {
          stages: {
            include: { requiredRole: { select: { id: true, name: true } } },
            orderBy: { stageOrder: "asc" },
          },
        },
      },
    },
  });

  if (!document || !document.workflowTemplate) return null;

  // Get all approvals for this document
  const approvals = await prisma.approval.findMany({
    where: {
      documentVersion: { documentId },
    },
    include: {
      stage: true,
      approver: { select: { id: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Build progress: map each stage → its approval status
  const stages = document.workflowTemplate.stages.map((stage) => {
    const approval = approvals.find((a) => a.stageId === stage.id);
    return {
      stageId: stage.id,
      stageOrder: stage.stageOrder,
      requiredRole: stage.requiredRole,
      status: approval?.status || "NotStarted",
      approvalId: approval?.id || null,
      approvedBy: approval?.status !== "Pending" ? approval?.approver : null,
      comment: approval?.comment || null,
      createdAt: approval?.createdAt || null,
    };
  });

  return {
    workflowName: document.workflowTemplate.name,
    documentStatus: document.status,
    isOwner: ownedDocument.ownerId === userId,
    stages,
  };
}

// ─── Get My Pending Approvals ────────────────────────────────────────────────

export async function getMyPendingApprovals(userId: string, userRoleId: string) {
  const approvals = await prisma.approval.findMany({
    where: {
      status: "Pending",
      stage: { requiredRoleId: userRoleId },
      documentVersion: {
        document: {
          ownerId: { not: userId }
        }
      }
    },
    include: {
      stage: {
        include: {
          requiredRole: { select: { name: true } },
          workflowTemplate: { select: { name: true } },
        },
      },
      documentVersion: {
        include: {
          document: {
            include: {
              owner: { select: { id: true, email: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return approvals.map((a) => ({
    approvalId: a.id,
    stageOrder: a.stage.stageOrder,
    requiredRole: a.stage.requiredRole.name,
    workflowName: a.stage.workflowTemplate.name,
    versionNumber: a.documentVersion.versionNumber,
    document: {
      id: a.documentVersion.document.id,
      title: a.documentVersion.document.title,
      owner: a.documentVersion.document.owner,
      status: a.documentVersion.document.status,
    },
    versionId: a.documentVersionId,
    submittedAt: a.createdAt,
  }));
}

// ─── Error ───────────────────────────────────────────────────────────────────

export class ApprovalError extends Error {
  public statusCode: number;
  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.name = "ApprovalError";
    this.statusCode = statusCode;
  }
}
