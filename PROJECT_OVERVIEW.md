# Enterprise Document Management System (DMS) - Technical Overview

This document provides a highly detailed, AI-readable technical overview of the Enterprise DMS project. It is designed to explain the architecture, data models, logic, and intended behavior of the system to serve as a baseline for reporting or onboarding.

## 1. High-Level Architecture & Tech Stack

This project is a modern, full-stack web application designed for secure document management, complex approval workflows, and extensive versioning capabilities.

**Core Technology Stack:**
- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript throughout (Strict mode)
- **Database Backend**: PostgreSQL 16
- **ORM**: Prisma (Version 5.22+)
- **Storage**: AWS S3 (using LocalStack for local development)
- **Containerization**: Docker & Docker Compose
- **Authentication**: Custom JWT-based authentication + Google OAuth

**Architectural Patterns:**
- **Service Layer Pattern**: Business logic is abstracted away from API routes into discrete services (e.g., `document.service.ts`, `approval.service.ts`).
- **Transaction-bound Operations**: Critical system state changes (like uploading a new document version or approving a stage) are strictly wrapped in Prisma transactions `prisma.$transaction` to guarantee atomicity.
- **Pre-signed URL Uploads/Downloads**: The application server never handles file byte streams directly. It issues short-lived S3 pre-signed URLs to the client for both uploading and downloading, drastically reducing server load.

---

## 2. Data Model (Prisma Schema)

The database schema (`schema.prisma`) is highly relational and designed around several distinct domains: Authentication/RBAC, Document Versioning, and Workflow/Approvals.

### 2.1 Auth & RBAC (Role-Based Access Control)
- **Role**: Defines a group (e.g., "Admin", "Reviewer").
- **Permission**: Granular actions (e.g., `document.read`, `document.delete`).
- **RolePermission**: Many-to-many relationship defining what a Role can do.
- **User**: The core user object, linking to a `Role`. Stores `passwordHash` (Argon2) or `oauthProvider`.
- **RefreshToken**: Used for secure JWT rotation.

### 2.2 Document & Versioning System
The document system mimics Git's branching and versioning functionality:
- **Document**: The top-level logical entity. Contains basic metadata (Title, Status). Statuses include `Draft`, `Pending`, `Approved`, `Rejected`, `Archived`.
- **Branch**: Documents can have multiple branches (default branch is `main`). Enables parallel editing or staging of different document scopes without modifying the live version.
- **DocumentVersion**: Represents a concrete iteration of a file on a specific branch. Contains:
  - `versionNumber` (auto-incrementing per branch)
  - `s3Key`: The pointer to the actual BLOB in AWS S3.
  - `fullTextContent`: Used for Full-Text Search.
  - `metadataJSON`: Flexible schema for document metadata.

### 2.3 Workflow Engine
A dynamic state machine for handling multi-step approvals:
- **WorkflowTemplate**: Defines a reusable workflow outline (e.g., "Standard Legal Review").
- **WorkflowStage**: Ordered steps within a template. Crucially, a stage requires an approver to hold a specific `requiredRoleId`.
- **Approval**: Links a `DocumentVersion` to a `WorkflowStage`. Tracks status (`Pending`, `Approved`, `Rejected`), the user who approved it, and comments.

### 2.4 Audit Logging
- **AuditLog**: An immutable ledger of actions. The Service layer logs actions (like `document.create` or `document.stage_approved`) with the acting user and entity relations.

---

## 3. Core Business Logic & File Structure

The `src/services` directory contains the heart of the business logic.

### 3.1 Document Service (`document.service.ts`)
Handles the complex lifecycle of document creation and versioning.
1. **Creation**: `createDocument` validates file types/sizes, creates the `Document` and `main` Branch, and returns an S3 upload URL.
2. **Confirmation**: `confirmUpload` is called by the client *after* S3 upload completes. It verifies the S3 object exists, then atomically generates the `DocumentVersion`.
3. **Branching/Restoring**: Users can branch off specific versions (`createBranch`) or rollback to old versions (`restoreVersion` creates a new version pointing back to the old S3 key).

### 3.2 Approval Service (`approval.service.ts`)
Manages the workflow state machine.
1. **Submit**: `submitForApproval` validates that the document is a `Draft`. It clears old approvals, attaches the document to a `WorkflowTemplate`, sets the Document status to `Pending`, and generates the first `Approval` stage.
2. **Progression**: `approveStage` verifies the user has the required Role, marks the stage Approved, and conditionally generates the *next* Approval stage, or marks the entire document as `Approved` if it was the final stage.

### 3.3 Auth & Validation (`auth.service.ts`, `validation.ts`)
- Implements secure credential-based login and Google OAuth bridging.
- Issues short-lived access JWTs and long-lived Refresh Tokens.
- Validation heavily uses `Zod` (e.g., validating route inputs).

---

## 4. Key Security & Implementation Features

1. **Defense-in-Depth Ownership Checks**: Any destructive or read action explicitly checks if the executing `userId` is the `ownerId` of the target entity.
2. **Transaction Integrity**: The application prevents race conditions specifically on version auto-incrementing. The Read-Latest → Increment → Write operation in version uploads is grouped in a serializable Prisma transaction.
3. **S3 Pre-Signed Coordination**:
   - `generateUploadUrl`: Allows the frontend to bypass Next.js API limits and upload 50MB+ pdfs directly to storage.
   - `s3Key` Hiding: The backend explicitly strips raw S3 Keys out of object payloads before returning them to the client to prevent path discovery/traversal attacks.
4. **Environment Isolation**: Handled via Docker compose connecting the Next application, a Postgres Database, and a LocalStack container mimicking S3 logic seamlessly.

---

## 5. Potential AI Analysis / Report Angles

If generating a report from this view, consider focusing on:
- **"Git-for-Documents"**: Highlighting the innovative use of `Branches` and `Versions` compared to traditional linear document management.
- **Workflow Flexibility**: How `WorkflowTemplates` decouple hardcoded approval logic from the source code, allowing database-driven dynamic logic.
- **Event-Driven Readiness**: The explicit atomic transactions and the `AuditLog` structure make this architecture prime for event-driven pub-sub systems (e.g., emitting Kafka events on Approval completion).
