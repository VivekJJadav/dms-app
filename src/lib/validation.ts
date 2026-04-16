import { z } from "zod";

// ─── Auth Schemas ─────────────────────────────────────────────────────────────

export const PASSWORD_COMPLEXITY_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])/;

export const PASSWORD_COMPLEXITY_MESSAGE =
  "Password must contain uppercase, lowercase, number, and special character";

export const registerSchema = z.object({
  email: z
    .string()
    .email("Invalid email address")
    .max(255, "Email must be at most 255 characters"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters")
    .regex(PASSWORD_COMPLEXITY_REGEX, PASSWORD_COMPLEXITY_MESSAGE),
  roleId: z.string().uuid("Invalid role selection").optional(),
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

// ─── Document Schemas ─────────────────────────────────────────────────────────

export const createDocumentSchema = z.object({
  title: z
    .string()
    .min(1, "Title is required")
    .max(500, "Title must be at most 500 characters"),
  workflowTemplateId: z.string().uuid().optional(),
});

export const createBranchSchema = z.object({
  name: z
    .string()
    .min(1, "Branch name is required")
    .max(100, "Branch name must be at most 100 characters")
    .regex(/^[a-z0-9\-]+$/, "Branch name must be lowercase alphanumeric with hyphens"),
  fromVersionId: z.string().uuid().optional(),
});

// ─── Search Schema ────────────────────────────────────────────────────────────

export const searchSchema = z.object({
  query: z.string().min(1).max(500),
  status: z.enum(["Draft", "Pending", "Approved", "Rejected", "Archived"]).optional(),
  ownerId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ─── Workflow Schemas ─────────────────────────────────────────────────────────

export const createWorkflowTemplateSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  stages: z.array(
    z.object({
      stageOrder: z.number().int().min(1),
      requiredRoleId: z.string().uuid(),
    })
  ).min(1, "At least one stage is required"),
});

// ─── Approval Schema ─────────────────────────────────────────────────────────

export const approvalActionSchema = z.object({
  status: z.enum(["Approved", "Rejected"]),
  comment: z.string().max(2000).optional(),
});

// ─── Utility ──────────────────────────────────────────────────────────────────

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type SearchInput = z.infer<typeof searchSchema>;
