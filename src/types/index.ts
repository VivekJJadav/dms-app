/** Shared TypeScript types for the Enterprise DMS */

export interface AuthenticatedUser {
  userId: string;
  email: string;
  roleId: string;
  roleName: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errors?: Record<string, string[]>;
}

/** Maximum characters for FTS content storage — prevents DB bloat */
export const FTS_MAX_CHARS = parseInt(process.env.FTS_MAX_CHARS || "512000", 10); // 500 KB default

/** S3 configuration constants */
export const S3_CONFIG = {
  MAX_FILE_SIZE: 50 * 1024 * 1024, // 50 MB
  ALLOWED_MIME_TYPES: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "text/markdown",
    "application/json",
    "image/png",
    "image/jpeg",
  ],
  SIGNED_URL_EXPIRY: 3600, // 1 hour
} as const;
