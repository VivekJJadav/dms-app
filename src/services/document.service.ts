import { prisma } from "@/lib/prisma";
import { Prisma, type PrismaClient } from "@prisma/client";

type TxClient = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

import {
  generateS3Key,
  generateUploadUrl,
  generateDownloadUrl,
  verifyObjectExists,
  ensureBucketExists,
  validateMimeType,
  validateFileSize,
  parseDocumentS3Key,
  StorageError,
} from "./s3.service";
import { logAction } from "./audit.service";
import { FTS_MAX_CHARS } from "@/types";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CreateDocumentResult {
  uploadUrl: string;
  documentId: string;
  branchId: string;
  s3Key: string;
}

export interface UploadVersionResult {
  uploadUrl: string;
  s3Key: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * Max size for fullTextContent field (from request body).
 * Prevents memory spike from a malicious client sending a 500MB text body.
 * This is SEPARATE from FTS_MAX_CHARS (which caps what goes into the DB).
 */
const MAX_FTS_BODY_BYTES = 1024 * 1024; // 1 MB max from client
const MAX_TRANSACTION_RETRIES = 3;

// ─── Sanitize Response ───────────────────────────────────────────────────────

/**
 * SECURITY INVARIANT: Strip s3Key from any document version
 * before returning to the client.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeVersion(version: any) {
  if (!version) return version;
  const { s3Key, ...safe } = version;
  void s3Key; // explicitly discard
  return safe;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeVersions(versions: any[]) {
  return versions.map(sanitizeVersion);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractFilenameFromS3Key(s3Key: string): string | null {
  const rawFilename = s3Key.split("/").pop();
  if (!rawFilename) {
    return null;
  }

  const decodedFilename = decodeURIComponent(rawFilename);
  return decodedFilename.replace(/^[0-9a-f-]{36}-/, "") || decodedFilename;
}

// ─── Ownership Helpers ───────────────────────────────────────────────────────

/**
 * SECURITY: Validate that a user has access to a document.
 * Currently checks ownership. Can be extended for shared documents later.
 */
async function validateDocumentAccess(
  documentId: string,
  userId: string,
  client: TxClient | typeof prisma = prisma
) {
  const document = await client.document.findUnique({
    where: { id: documentId },
  });
  if (!document) {
    throw new DocumentError("Document not found", 404);
  }
  if (document.ownerId !== userId) {
    throw new DocumentError("Access denied: you do not own this document", 403);
  }
  return document;
}

async function hasPendingApprovalAccess(
  documentId: string,
  userRoleId: string,
  client: TxClient | typeof prisma = prisma
): Promise<boolean> {
  const approval = await client.approval.findFirst({
    where: {
      status: "Pending",
      stage: { requiredRoleId: userRoleId },
      documentVersion: { documentId },
    },
    select: { id: true },
  });

  return Boolean(approval);
}

async function assertDocumentReadAccess(
  documentId: string,
  userId: string,
  userRoleId: string,
  userRoleName: string,
  client: TxClient | typeof prisma = prisma
) {
  const document = await client.document.findUnique({
    where: { id: documentId },
  });

  if (!document) {
    throw new DocumentError("Document not found", 404);
  }

  if (document.ownerId === userId || userRoleName === "Admin") {
    return document;
  }

  if (await hasPendingApprovalAccess(documentId, userRoleId, client)) {
    return document;
  }

  throw new DocumentError("Access denied: you do not have preview access to this document", 403);
}

/**
 * SECURITY: Validate that a branch belongs to a document.
 */
async function validateBranchBelongsToDocument(
  branchId: string,
  documentId: string,
  client: TxClient | typeof prisma = prisma
) {
  const branch = await client.branch.findUnique({
    where: { id: branchId },
  });
  if (!branch || branch.documentId !== documentId) {
    throw new DocumentError("Branch not found or does not belong to this document", 404);
  }
  return branch;
}

export async function assertDocumentBranchAccess(
  userId: string,
  documentId: string,
  branchId: string,
  client: TxClient | typeof prisma = prisma
) {
  await validateDocumentAccess(documentId, userId, client);
  await validateBranchBelongsToDocument(branchId, documentId, client);
}

function assertS3KeyMatchesDocumentBranch(
  s3Key: string,
  documentId: string,
  branchId: string
) {
  const parsed = parseDocumentS3Key(s3Key);
  if (!parsed) {
    throw new DocumentError("Invalid document storage key", 400);
  }

  if (parsed.documentId !== documentId || parsed.branchId !== branchId) {
    throw new DocumentError("Storage key does not match the target document branch", 400);
  }
}

function isRetryableTransactionError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2034" || error.code === "P2002")
  );
}

async function runDocumentTransaction<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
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

  throw new DocumentError("Document update could not be completed safely. Please try again.", 409);
}

async function resetWorkflowStateForContentChange(
  tx: TxClient,
  documentId: string,
  branchId: string
): Promise<void> {
  const document = await tx.document.findUnique({
    where: { id: documentId },
    select: { currentBranchId: true },
  });

  if (!document) {
    throw new DocumentError("Document not found", 404);
  }

  if (document.currentBranchId !== branchId) {
    await tx.document.update({
      where: { id: documentId },
      data: { updatedAt: new Date() },
    });
    return;
  }

  await tx.approval.deleteMany({
    where: { documentVersion: { documentId } },
  });

  await tx.document.update({
    where: { id: documentId },
    data: {
      status: "Draft",
      updatedAt: new Date(),
    },
  });
}

/**
 * Validate fullTextContent body size to prevent memory spikes.
 */
function validateFullTextContent(text?: string): string | null {
  if (!text) return null;
  if (new TextEncoder().encode(text).length > MAX_FTS_BODY_BYTES) {
    throw new DocumentError(
      `fullTextContent body exceeds maximum size of ${MAX_FTS_BODY_BYTES} bytes`,
      413
    );
  }
  // Truncate to DB column cap
  return text.substring(0, FTS_MAX_CHARS);
}

function toDocumentError(
  error: unknown,
  fallbackMessage: string = "Document storage is unavailable."
): DocumentError {
  if (error instanceof DocumentError) {
    return error;
  }

  if (error instanceof StorageError) {
    return new DocumentError(error.message, error.statusCode);
  }

  return new DocumentError(fallbackMessage, 503);
}

// ─── Create Document ────────────────────────────────────────────────────────

/**
 * Step 1 of the upload flow:
 *  - Creates a Document with status Draft
 *  - Creates a default "main" branch
 *  - Generates a pre-signed upload URL
 *  - Returns the URL + IDs for the confirm step
 */
export async function createDocument(
  userId: string,
  title: string,
  documentType: string,
  filename: string,
  contentType: string,
  fileSize: number
): Promise<CreateDocumentResult> {
  // Validate file
  if (!validateMimeType(contentType)) {
    throw new DocumentError(`File type '${contentType}' is not allowed`, 400);
  }
  if (!validateFileSize(fileSize)) {
    throw new DocumentError(
      `File size must be between 1 byte and 50MB`,
      400
    );
  }

  try {
    await ensureBucketExists();
  } catch (error) {
    throw toDocumentError(error);
  }

  const workflowTemplate = await prisma.workflowTemplate.findUnique({
    where: { documentType },
    select: { id: true, name: true },
  });

  if (!workflowTemplate) {
    throw new DocumentError(
      `No workflow is configured for document type '${documentType}'. Create one in Workflows first.`,
      400
    );
  }

  // Create document + default branch in a transaction
  const result = await prisma.$transaction(async (tx: TxClient) => {
    const document = await tx.document.create({
      data: {
        title,
        documentType,
        ownerId: userId,
        workflowTemplateId: workflowTemplate.id,
        status: "Draft",
      },
    });

    const branch = await tx.branch.create({
      data: {
        documentId: document.id,
        name: "main",
        createdBy: userId,
      },
    });

    // Set the current branch
    await tx.document.update({
      where: { id: document.id },
      data: { currentBranchId: branch.id },
    });

    return { document, branch };
  });

  // Generate S3 key and upload URL
  const s3Key = generateS3Key(result.document.id, result.branch.id, filename);
  const uploadUrl = await generateUploadUrl(s3Key, contentType);

  // Audit
  await logAction(userId, "document.create", "Document", result.document.id, {
    title,
    documentType,
    workflowTemplateId: workflowTemplate.id,
    workflowName: workflowTemplate.name,
    filename,
    contentType,
    fileSize,
  });

  return {
    uploadUrl,
    documentId: result.document.id,
    branchId: result.branch.id,
    s3Key,
  };
}

// ─── Confirm Upload ──────────────────────────────────────────────────────────

/**
 * Step 2 of the upload flow:
 *  - Verifies OWNERSHIP
 *  - Verifies the file exists in S3
 *  - Creates DocumentVersion record (version 1) inside a transaction
 *  - Returns the sanitized version (no s3Key)
 */
export async function confirmUpload(
  userId: string,
  documentId: string,
  branchId: string,
  s3Key: string,
  metadata?: Record<string, unknown>,
  fullTextContent?: string
) {
  assertS3KeyMatchesDocumentBranch(s3Key, documentId, branchId);

  // Verify file was actually uploaded to S3
  let s3Result;
  try {
    s3Result = await verifyObjectExists(s3Key);
  } catch (error) {
    throw toDocumentError(error);
  }

  if (!s3Result.exists) {
    throw new DocumentError("File not found in storage. Upload may have failed.", 400);
  }

  // Validate body size
  const truncatedText = validateFullTextContent(fullTextContent);

  // Use transaction to ensure atomicity
  const version = await runDocumentTransaction(async (tx: TxClient) => {
    // SECURITY: Verify ownership inside transaction
    await assertDocumentBranchAccess(userId, documentId, branchId, tx);

    const existingVersion = await tx.documentVersion.findFirst({
      where: { documentId, branchId, versionNumber: 1 },
    });

    if (existingVersion) {
      if (existingVersion.s3Key === s3Key) {
        return existingVersion;
      }
      throw new DocumentError("Initial version has already been confirmed for this branch", 409);
    }

    return tx.documentVersion.create({
      data: {
        documentId,
        branchId,
        versionNumber: 1,
        s3Key,
        contentHash: null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        metadataJSON: (metadata ?? null) as any,
        fullTextContent: truncatedText,
        createdBy: userId,
      },
    });
  });

  // Audit
  await logAction(userId, "document.upload_version", "DocumentVersion", version.id, {
    documentId,
    branchId,
    versionNumber: 1,
  });

  return sanitizeVersion(version);
}

// ─── Upload New Version ──────────────────────────────────────────────────────

/**
 * Generate a pre-signed URL for uploading a new version to an existing
 * document on a specific branch.
 *
 * SECURITY FIX: Now validates ownership before generating URL.
 */
export async function requestVersionUpload(
  userId: string,
  documentId: string,
  branchId: string,
  filename: string,
  contentType: string,
  fileSize: number
): Promise<UploadVersionResult> {
  // Validate file
  if (!validateMimeType(contentType)) {
    throw new DocumentError(`File type '${contentType}' is not allowed`, 400);
  }
  if (!validateFileSize(fileSize)) {
    throw new DocumentError(`File size must be between 1 byte and 50MB`, 400);
  }

  // SECURITY: Verify user owns the document
  await validateDocumentAccess(documentId, userId);

  // Verify branch belongs to this document
  await validateBranchBelongsToDocument(branchId, documentId);

  try {
    await ensureBucketExists();
  } catch (error) {
    throw toDocumentError(error);
  }

  const s3Key = generateS3Key(documentId, branchId, filename);
  const uploadUrl = await generateUploadUrl(s3Key, contentType);

  return { uploadUrl, s3Key };
}

// ─── Confirm New Version ─────────────────────────────────────────────────────

/**
 * Confirm a new version upload. Auto-increments version number.
 *
 * SECURITY FIX: Entire read-increment-write is inside a serializable
 * transaction to prevent version number race conditions.
 * The @@unique([branchId, versionNumber]) constraint is a final safety net.
 */
export async function confirmVersionUpload(
  userId: string,
  documentId: string,
  branchId: string,
  s3Key: string,
  metadata?: Record<string, unknown>,
  fullTextContent?: string
) {
  assertS3KeyMatchesDocumentBranch(s3Key, documentId, branchId);

  // Verify S3 upload
  let s3Result;
  try {
    s3Result = await verifyObjectExists(s3Key);
  } catch (error) {
    throw toDocumentError(error);
  }

  if (!s3Result.exists) {
    throw new DocumentError("File not found in storage. Upload may have failed.", 400);
  }

  // Validate body size
  const truncatedText = validateFullTextContent(fullTextContent);

  // SECURITY FIX: Transaction wraps the entire
  // read-latest → increment → create sequence
  const version = await runDocumentTransaction(async (tx: TxClient) => {
    // Verify ownership inside transaction
    await assertDocumentBranchAccess(userId, documentId, branchId, tx);

    // Get latest version number — inside transaction for consistency
    const latestVersion = await tx.documentVersion.findFirst({
      where: { documentId, branchId },
      orderBy: { versionNumber: "desc" },
    });

    const nextVersionNumber = (latestVersion?.versionNumber ?? 0) + 1;

    const created = await tx.documentVersion.create({
      data: {
        documentId,
        branchId,
        versionNumber: nextVersionNumber,
        s3Key,
        contentHash: null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        metadataJSON: (metadata ?? null) as any,
        fullTextContent: truncatedText,
        createdBy: userId,
      },
    });

    await resetWorkflowStateForContentChange(tx, documentId, branchId);

    return created;
  });

  // Audit
  await logAction(userId, "document.upload_version", "DocumentVersion", version.id, {
    documentId,
    branchId,
    versionNumber: version.versionNumber,
  });

  return sanitizeVersion(version);
}

export async function getDocument(userId: string, userRoleId: string, userRoleName: string, documentId: string) {
  await assertDocumentReadAccess(documentId, userId, userRoleId, userRoleName);

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      owner: { select: { id: true, email: true } },
      workflowTemplate: { select: { id: true, name: true, documentType: true } },
      branches: {
        select: { id: true, name: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
      currentBranch: { select: { id: true, name: true } },
    },
  });

  if (!document) {
    throw new DocumentError("Document not found", 404);
  }

  return document;
}

// ─── List Documents ──────────────────────────────────────────────────────────

export async function listDocuments(
  userId: string,
  page: number = 1,
  limit: number = 20,
  filters?: {
    ownerId?: string;
    status?: string;
  }
) {
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { ownerId: userId };
  if (filters?.ownerId && filters.ownerId !== userId) {
    throw new DocumentError("Access denied: you can only list your own documents", 403);
  }
  if (filters?.status) where.status = filters.status;

  const [documents, total] = await Promise.all([
    prisma.document.findMany({
      where,
      include: {
        owner: { select: { id: true, email: true } },
        currentBranch: { select: { id: true, name: true } },
        workflowTemplate: { select: { id: true, name: true, documentType: true } },
      },
      orderBy: { updatedAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.document.count({ where }),
  ]);

  return {
    documents,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ─── Delete Document ─────────────────────────────────────────────────────────

export async function deleteDocument(userId: string, documentId: string) {
  // SECURITY: Verify ownership
  const document = await validateDocumentAccess(documentId, userId);

  // Cascade delete handles branches and versions in DB
  await prisma.document.delete({ where: { id: documentId } });

  // Audit
  await logAction(userId, "document.delete", "Document", documentId, {
    title: document.title,
  });
}

// ─── Get Version History ──────────────────────────────────────────────────────

export async function getVersionHistory(
  userId: string,
  userRoleId: string,
  userRoleName: string,
  documentId: string,
  branchId: string
) {
  await assertDocumentReadAccess(documentId, userId, userRoleId, userRoleName);
  await validateBranchBelongsToDocument(branchId, documentId);

  const versions = await prisma.documentVersion.findMany({
    where: { documentId, branchId },
    orderBy: { versionNumber: "desc" },
    include: {
      creator: { select: { id: true, email: true } },
    },
  });

  return sanitizeVersions(versions);
}

// ─── Download Version ────────────────────────────────────────────────────────

/**
 * Generate a signed download URL for a specific version.
 * SECURITY: The s3Key is read from the DB, never from client input.
 */
export async function downloadVersion(
  userId: string,
  userRoleId: string,
  userRoleName: string,
  versionId: string
) {
  const version = await prisma.documentVersion.findUnique({
    where: { id: versionId },
    include: { document: { select: { id: true, ownerId: true } } },
  });

  if (!version || !version.s3Key) {
    throw new DocumentError("Version not found or has no file", 404);
  }

  const isOwner = version.document.ownerId === userId;
  const isAdmin = userRoleName === "Admin";
  const canReview =
    !isOwner && !isAdmin
      ? await hasPendingApprovalAccess(version.document.id, userRoleId)
      : false;

  if (!isOwner && !isAdmin && !canReview) {
    throw new DocumentError("Access denied: you do not have preview access to this document", 403);
  }

  let downloadUrl: string;
  try {
    downloadUrl = await generateDownloadUrl(version.s3Key);
  } catch (error) {
    throw toDocumentError(error, "Document download is unavailable.");
  }

  const metadata = isRecord(version.metadataJSON) ? version.metadataJSON : null;
  let contentType = typeof metadata?.contentType === "string" ? metadata.contentType : null;

  if (!contentType) {
    try {
      const objectInfo = await verifyObjectExists(version.s3Key);
      contentType = objectInfo.contentType ?? null;
    } catch {
      contentType = null;
    }
  }

  const filename =
    typeof metadata?.filename === "string" ? metadata.filename : extractFilenameFromS3Key(version.s3Key);

  // Audit
  await logAction(userId, "document.download", "DocumentVersion", versionId, {
    documentId: version.documentId,
    branchId: version.branchId,
    versionNumber: version.versionNumber,
  });

  return { downloadUrl, contentType, filename };
}

// ─── Create Branch ───────────────────────────────────────────────────────────

/**
 * Create a new branch from a specific version.
 * The new branch starts at version 1 with a copy reference
 * to the source version's S3 key.
 *
 * SECURITY: Validates document ownership.
 */
export async function createBranch(
  userId: string,
  documentId: string,
  branchName: string,
  fromVersionId?: string
) {
  // SECURITY: Verify ownership
  await validateDocumentAccess(documentId, userId);

  // If branching from a specific version, get its data
  let sourceVersion = null;
  if (fromVersionId) {
    sourceVersion = await prisma.documentVersion.findUnique({
      where: { id: fromVersionId },
    });
    if (!sourceVersion || sourceVersion.documentId !== documentId) {
      throw new DocumentError("Source version not found or does not belong to this document", 404);
    }
  }

  // Create branch + optional initial version in a transaction
  const result = await prisma.$transaction(async (tx: TxClient) => {
    // Check branch name uniqueness inside transaction
    const existing = await tx.branch.findUnique({
      where: { documentId_name: { documentId, name: branchName } },
    });
    if (existing) {
      throw new DocumentError(`Branch '${branchName}' already exists`, 409);
    }

    const branch = await tx.branch.create({
      data: {
        documentId,
        name: branchName,
        createdBy: userId,
      },
    });

    let initialVersion = null;
    if (sourceVersion) {
      initialVersion = await tx.documentVersion.create({
        data: {
          documentId,
          branchId: branch.id,
          versionNumber: 1,
          s3Key: sourceVersion.s3Key,
          contentHash: sourceVersion.contentHash,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          metadataJSON: sourceVersion.metadataJSON as any,
          fullTextContent: sourceVersion.fullTextContent,
          createdBy: userId,
        },
      });
    }

    return { branch, initialVersion };
  });

  // Audit
  await logAction(userId, "document.branch_create", "Branch", result.branch.id, {
    documentId,
    branchName,
    fromVersionId: fromVersionId ?? null,
  });

  return {
    branch: result.branch,
    initialVersion: result.initialVersion
      ? sanitizeVersion(result.initialVersion)
      : null,
  };
}

// ─── Restore Version ─────────────────────────────────────────────────────────

/**
 * Restore to a previous version by creating a NEW version record
 * that points to the same S3 key. Does NOT modify the old version.
 *
 * SECURITY FIX: Validates ownership + branch, wraps version increment
 * in a transaction.
 */
export async function restoreVersion(
  userId: string,
  documentId: string,
  branchId: string,
  sourceVersionId: string
) {
  // SECURITY FIX: Transaction wraps everything
  const restoredVersion = await runDocumentTransaction(async (tx: TxClient) => {
    // Verify ownership
    await assertDocumentBranchAccess(userId, documentId, branchId, tx);

    // Get the source version
    const sourceVersion = await tx.documentVersion.findUnique({
      where: { id: sourceVersionId },
    });

    if (!sourceVersion || sourceVersion.documentId !== documentId) {
      throw new DocumentError("Source version not found", 404);
    }

    // Get the latest version number in the branch — inside transaction
    const latestVersion = await tx.documentVersion.findFirst({
      where: { documentId, branchId },
      orderBy: { versionNumber: "desc" },
    });

    const nextVersionNumber = (latestVersion?.versionNumber ?? 0) + 1;

    // Create a new version pointing to the source's S3 key
    const restored = await tx.documentVersion.create({
      data: {
        documentId,
        branchId,
        versionNumber: nextVersionNumber,
        s3Key: sourceVersion.s3Key,
        contentHash: sourceVersion.contentHash,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        metadataJSON: sourceVersion.metadataJSON as any,
        fullTextContent: sourceVersion.fullTextContent,
        createdBy: userId,
      },
    });

    await resetWorkflowStateForContentChange(tx, documentId, branchId);

    return restored;
  });

  // Audit
  await logAction(userId, "document.restore", "DocumentVersion", restoredVersion.id, {
    documentId,
    branchId,
    sourceVersionId,
    restoredToVersion: restoredVersion.versionNumber,
  });

  return sanitizeVersion(restoredVersion);
}

// ─── Error Class ──────────────────────────────────────────────────────────────

export class DocumentError extends Error {
  public statusCode: number;

  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.name = "DocumentError";
    this.statusCode = statusCode;
  }
}
