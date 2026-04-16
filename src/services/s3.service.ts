import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { S3_CONFIG } from "@/types";
import { v4 as uuidv4 } from "uuid";

// ─── S3 Client ────────────────────────────────────────────────────────────────

const s3Client = new S3Client({
  region: process.env.S3_REGION || "us-east-1",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY || "",
    secretAccessKey: process.env.S3_SECRET || "",
  },
  // For local development with any S3-compatible endpoint (for example MinIO)
  ...(process.env.S3_ENDPOINT
    ? {
        endpoint: process.env.S3_ENDPOINT,
        forcePathStyle: true,
      }
    : {}),
});

const BUCKET = process.env.S3_BUCKET || "";
const ENDPOINT = process.env.S3_ENDPOINT || "";

// ─── Errors & Configuration ──────────────────────────────────────────────────

export class StorageError extends Error {
  public statusCode: number;

  constructor(message: string, statusCode: number = 503, options?: { cause?: unknown }) {
    super(message);
    this.name = "StorageError";
    this.statusCode = statusCode;
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

function getMissingStorageEnv(): string[] {
  const missing: string[] = [];

  if (!process.env.S3_BUCKET?.trim()) missing.push("S3_BUCKET");
  if (!process.env.S3_ACCESS_KEY?.trim()) missing.push("S3_ACCESS_KEY");
  if (!process.env.S3_SECRET?.trim()) missing.push("S3_SECRET");

  return missing;
}

function endpointHint() {
  return ENDPOINT ? ` at ${ENDPOINT}` : "";
}

function isConnectivityError(message: string): boolean {
  return /econnrefused|enotfound|getaddrinfo|timeout|timed out|network|socket|connect|fetch failed/i.test(
    message
  );
}

function isCredentialError(message: string): boolean {
  return /credential|access key|secret access key|signature/i.test(message);
}

function assertStorageConfigured(): void {
  const missing = getMissingStorageEnv();
  if (missing.length > 0) {
    throw new StorageError(
      `Document storage is not configured. Missing ${missing.join(", ")}.`,
      500
    );
  }
}

export function toStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) {
    return error;
  }

  if (error instanceof S3ServiceException) {
    if (error.name === "NotFound" || error.name === "NoSuchBucket") {
      return new StorageError(
        `Document storage bucket '${BUCKET}' was not found. Check S3_BUCKET and your storage service.`,
        503,
        { cause: error }
      );
    }

    if (error.$metadata.httpStatusCode === 403) {
      return new StorageError(
        "Document storage credentials were rejected. Check S3_ACCESS_KEY and S3_SECRET.",
        500,
        { cause: error }
      );
    }

    return new StorageError(
      error.message || "Document storage request failed.",
      503,
      { cause: error }
    );
  }

  if (error instanceof Error) {
    if (isConnectivityError(error.message)) {
      return new StorageError(
        `Document storage is unavailable${endpointHint()}. Start LocalStack or update S3_ENDPOINT.`,
        503,
        { cause: error }
      );
    }

    if (isCredentialError(error.message)) {
      return new StorageError(
        "Document storage credentials are invalid or missing. Check S3_ACCESS_KEY and S3_SECRET.",
        500,
        { cause: error }
      );
    }

    return new StorageError(
      error.message || "Document storage is unavailable.",
      503,
      { cause: error }
    );
  }

  return new StorageError("Document storage is unavailable.", 503, { cause: error });
}

// ─── Validation ───────────────────────────────────────────────────────────────

export function validateMimeType(mimeType: string): boolean {
  return S3_CONFIG.ALLOWED_MIME_TYPES.includes(mimeType as typeof S3_CONFIG.ALLOWED_MIME_TYPES[number]);
}

export function validateFileSize(sizeBytes: number): boolean {
  return sizeBytes > 0 && sizeBytes <= S3_CONFIG.MAX_FILE_SIZE;
}

// ─── Key Generation ───────────────────────────────────────────────────────────

/**
 * Generate a unique S3 key for a document version.
 * Format: documents/{documentId}/{branchId}/{uuid}-{filename}
 * 
 * The key is NEVER exposed to the client — only pre-signed URLs are returned.
 */
export function generateS3Key(
  documentId: string,
  branchId: string,
  originalFilename: string
): string {
  const sanitized = originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `documents/${documentId}/${branchId}/${uuidv4()}-${sanitized}`;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseDocumentS3Key(
  s3Key: string
): { documentId: string; branchId: string } | null {
  const parts = s3Key.split("/");
  if (parts.length !== 4 || parts[0] !== "documents" || !parts[3]) {
    return null;
  }

  const [, documentId, branchId] = parts;
  if (!UUID_REGEX.test(documentId) || !UUID_REGEX.test(branchId)) {
    return null;
  }

  return { documentId, branchId };
}

// ─── Pre-Signed Upload URL ───────────────────────────────────────────────────

/**
 * Generate a pre-signed PUT URL for direct client-to-S3 upload.
 * 
 * The client uploads directly — files never touch our server.
 * The pre-signed URL is scoped to:
 *   - specific key
 *   - specific content type
 *   - expiry (default 15 minutes)
 */
export async function generateUploadUrl(
  s3Key: string,
  contentType: string,
  expiresInSeconds: number = 900 // 15 minutes
): Promise<string> {
  assertStorageConfigured();

  try {
    const command = new PutObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
      ContentType: contentType,
    });

    return await getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  } catch (error) {
    throw toStorageError(error);
  }
}

// ─── Pre-Signed Download URL ─────────────────────────────────────────────────

/**
 * Generate a pre-signed GET URL for secure download.
 * Short expiry (2-5 minutes) to minimize URL leakage risk.
 * 
 * SECURITY: The raw s3Key is never sent to the client.
 * Only the signed URL is returned.
 */
export async function generateDownloadUrl(
  s3Key: string,
  expiresInSeconds: number = 300 // 5 minutes
): Promise<string> {
  assertStorageConfigured();

  try {
    const command = new GetObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
    });

    return await getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  } catch (error) {
    throw toStorageError(error);
  }
}

// ─── Verify Upload Completed ─────────────────────────────────────────────────

/**
 * Check that an object exists in S3 at the given key.
 * Used to confirm that the client actually uploaded the file
 * before creating the version record.
 */
export async function verifyObjectExists(
  s3Key: string
): Promise<{ exists: boolean; contentLength?: number; contentType?: string }> {
  assertStorageConfigured();

  try {
    const command = new HeadObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
    });
    const response = await s3Client.send(command);
    return {
      exists: true,
      contentLength: response.ContentLength,
      contentType: response.ContentType,
    };
  } catch (error) {
    if (error instanceof S3ServiceException && (error.name === "NotFound" || error.name === "NoSuchKey")) {
      return { exists: false };
    }

    throw toStorageError(error);
  }
}

export async function ensureBucketExists(): Promise<void> {
  assertStorageConfigured();

  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: BUCKET }));
  } catch (error) {
    if (error instanceof S3ServiceException && error.name !== "NotFound" && error.name !== "NoSuchBucket") {
      throw toStorageError(error);
    }

    try {
      await s3Client.send(new CreateBucketCommand({ Bucket: BUCKET }));
    } catch (createError) {
      throw toStorageError(createError);
    }
  }
}

export async function uploadObject(
  s3Key: string,
  body: Buffer | Uint8Array,
  contentType: string
): Promise<void> {
  await ensureBucketExists();

  try {
    const command = new PutObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
      Body: body,
      ContentType: contentType,
    });

    await s3Client.send(command);
  } catch (error) {
    throw toStorageError(error);
  }
}

// ─── Delete Object ───────────────────────────────────────────────────────────

export async function deleteObject(s3Key: string): Promise<void> {
  assertStorageConfigured();

  try {
    const command = new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
    });
    await s3Client.send(command);
  } catch (error) {
    throw toStorageError(error);
  }
}
