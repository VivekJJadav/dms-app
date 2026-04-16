# Enterprise DMS - Report Content Generation

This document contains the detailed sections requested for your project report. You can directly copy and paste these into the relevant chapters of your documentation.

## 1. Feature List by Role 

### Admin Features
*   **System Configuration:** Manage workflow templates, define approval stages, and configure global system settings.
*   **User & Role Management:** Complete CRUD (Create, Read, Update, Delete) access for the `User`, `Role`, and `Permission` entities.
*   **Full System Visibility:** Oversee all documents, bypass locks if necessary, and view holistic system status.
*   **Audit Oversight:** Access the complete, immutable `AuditLog` to trace any action taken by any user across the system.

### Reviewer/Approver Features
*   **Approval Queue:** Access a dedicated dashboard for "My Pending Approvals".
*   **Stage Processing:** Approve or reject documents currently assigned to their specific Role (e.g., Legal, Manager).
*   **Commenting:** Attach mandatory or optional feedback/comments when approving or rejecting a document stage.
*   **Document Inspection:** Securely download and review the exact document version locked in the current approval stage.

### User/Employee Features
*   **Secure Document Upload:** Upload files bypassing API limits via secure, pre-signed S3 URLs.
*   **Versioning System:** Upload new iterations of existing documents, auto-incrementing the version number.
*   **Branching ("Git for Documents"):** Create isolated workspaces (branches) from specific document versions to work on structural changes without affecting the live/main branch.
*   **Restoration:** Restore a document back to a previous version if an error was made.
*   **Approval Submission:** Push a Draft document into a dynamic, multi-stage approval workflow.

### System/Automatic Features
*   **Role-Based Access Enforcement (RBAC):** Strict backend enforcement verifying ownership and roles on every request.
*   **Full-Text Search:** High-performance architectural capability to search within document metadata and content.
*   **Atomic Transactions:** Prevents race-conditions (e.g., two people uploading a version simultaneously) using database-level locks.
*   **Secure S3 Handling:** Real-time generation of temporary URLs; raw paths are never exposed to the client.
*   **OAuth Integration:** Seamless, secure authentication using Google OAuth and custom JWT rotation.

---

## 2. Current System vs. Proposed System

### The Current/Manual System
Traditional document management often relies on shared network drives, chaotic email chains, and manual tracking spreadsheets. 

**Weaknesses:**
*   **Lack of Version Control:** Documents become cluttered with names like `Final_v2_ACTUAL_FINAL.pdf`, leading to confusion over the authoritative version.
*   **Workflow Bottlenecks:** Manual approvals require chasing down managers via email. It is impossible to programmatically track whose desk a document is sitting on.
*   **Security Risks:** Shared drives lack granular permissions. Anyone with access can overwrite or delete files without leaving an audit trail.
*   **No Accountability:** Changes cannot be reliably linked to specific users once a document is downloaded and re-uploaded.

### The Proposed System (Enterprise DMS)
The new DMS centralizes, secures, and automates document lifecycles.

**Why it is Better (Requirements Addressed):**
*   **Absolute Version Truth:** By adopting a Git-like tree structure, there is always a singular, mathematical "latest version" on any given branch.
*   **Automated State Machines:** Workflow Templates route documents automatically. If Stage 1 (Manager) approves, it instantly appears in the queue for Stage 2 (Legal).
*   **Traceability:** Every action—from login to document branching—writes an immutable record to the Audit Log.
*   **Scalable Storage:** Utilizing AWS S3 allows the system to scale infinitely without bogging down the primary application database.

---

## 3. Methodology and Planning

### Development Methodology
The project was developed using an **Agile Methodology with iterative, milestone-driven sprints**. Because this was primarily solo/small-team development, the focus was placed on rapid prototyping, continuous integration, and phased architectural expansion.

### Timeline (Gantt Chart Details)
*   **Week 1: Requirement Analysis & Architecture** 
    *   Defining the core concept (Branches/Versions).
    *   Selecting the tech stack (Next.js, Prisma, S3).
*   **Week 2: Database Design & Auth Setup**
    *   Building the Prisma schema.
    *   Implementing JWT-based Auth and Role-Based Access Control (RBAC).
*   **Week 3: Core Document Engine**
    *   Implementing AWS S3 LocalStack via Docker.
    *   Writing the Document Service (Upload, Branches, Versions).
*   **Week 4: Workflow Engine & Approvals**
    *   Designing the Approval state machine.
    *   Building the Approvals UI and Dashboard.
*   **Week 5: Audit Logging & Search**
    *   Integrating immutable audit hooks into the service layer.
    *   Setting up full-text search indexing constraints.
*   **Week 6: Testing, Dockerization & Optimization**
    *   Writing tests, resolving concurrency issues, and finalizing Docker Compose environments.

---

## 4. Database and Workflow Specifics

### Final List of Models Used
1.  `Role` (id, name, description)
2.  `Permission` (id, name)
3.  `User` (id, email, passwordHash, roleId)
4.  `Document` (id, title, ownerId, status, currentBranchId)
5.  `Branch` (id, documentId, name, createdBy)
6.  `DocumentVersion` (id, branchId, versionNumber, s3Key, fullTextContent)
7.  `WorkflowTemplate` (id, name)
8.  `WorkflowStage` (id, stageOrder, requiredRoleId)
9.  `Approval` (id, documentVersionId, stageId, status)
10. `AuditLog` (id, userId, action, entityId)

### Relationship Summary
*   A **User** has one **Role**.
*   A **Document** belongs to a **User** (Owner), has many **Branches**, and follows one **WorkflowTemplate**.
*   A **Branch** is a child of a Document and acts as a container for many **DocumentVersions**.
*   An **Approval** joins a specific **DocumentVersion** to a specific **WorkflowStage**.

### Approval Workflow Sequence
1.  **Draft Initialization:** User uploads a file; a `Document` + `Branch` + `DocumentVersion` (v1) is created. Status: `Draft`.
2.  **Submission:** User submits the document. The system attaches a `WorkflowTemplate` and changes status to `Pending`.
3.  **Stage 1 Instantiation:** An `Approval` record is dynamically created for Stage Order 1.
4.  **Reviewer Action:** A User with the required Role for Stage 1 logs in, sees the document, and marks it `Approved`.
5.  **Subsequent Stages:** The system detects a Stage 2. It creates a new `Approval` record for the next Role in the sequence.
6.  **Finalization:** The final stage is approved. The Document status globally updates to `Approved`.

---

## 5. Testing Details

### Testing Approach
The system was validated using a mix of **Automated integration API testing** (via cURL/Postman) and **Manual UI verification**. 

### Sample Test Cases
| Test ID | Scenario | Expected Output | Actual Output | Status |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | User attempts to upload 100MB file when limit is 50MB. | API rejects with 400 Bad Request error. | API rejected with specific file-size error. | Pass |
| **TC-02** | User requests S3 download URL for a file they do not own. | API throws 403 Forbidden Access error. | Encountered 403 Access Denied. | Pass |
| **TC-03** | Two users attempt to upload Version 2 at the exact same millisecond. | Transaction lock forces one to become Version 2, the other Version 3. | DB constraints enforced sequential numbering. | Pass |
| **TC-04** | Branching from a specific existing version (e.g., v3). | New branch starts at v1, pointing to v3's exact S3 key. | New branch created successfully with copied pointer. | Pass |
| **TC-05** | Stage 1 Approver attempts to approve Stage 2. | System rejects based on `requiredRoleId` mismatch. | Rejection due to Role violation. | Pass |
| **TC-06** | Stage 2 Approver logs in while document is still at Stage 1. | Document is not visible in Stage 2's pending queue. | Queue is empty; pipeline respected order. | Pass |

### Common Bugs Found & Fixed
*   **Bug:** Client UI crashing when large `fullTextContent` strings were passed in JSON.
    *   **Fix:** Added strict 1MB byte-level validation middleware before JSON parsing.

---

## 6. Problems Faced During Project

### Technical Challenges
*   **Race Conditions in Version Numbering:** Early builds allowed multiple clients to upload a "Version 2" simultaneously. 
    *   **Solution:** Rewrote the `confirmVersionUpload` logic to utilize strict `prisma.$transaction` serializable isolation levels alongside a composite unique database index (`@@unique([branchId, versionNumber])`).
*   **Bypassing Next.js Payload Limits for Storage:** Next.js API routes struggled and timed out when users uploaded large PDFs natively through the backend.
    *   **Solution:** Removed the backend as a middleman. Implemented AWS pre-signed URLs where the backend simply hands the client a cryptographic token permitting direct-to-storage upload.
*   **Workflow State Machine Complexity:** Hardcoding workflow logic "If Legal approves, send to HR" was unscalable.
    *   **Solution:** Engineered an entirely database-driven abstraction using `Templates` and ordered `Stages` linked to `Roles`. 

### Non-Technical Challenges
*   **Scope Creep:** Constantly wanting to add features (like real-time web sockets) threatened the core timeline. 
    *   **Solution:** Maintained strict Agile sprints, logging "nice to have" features into a product backlog to ensure the MVP workflow engine was completed first.

---

## 7. References

1.  **Next.js Documentation:** Full-stack routing, App Router concepts, and server actions. (https://nextjs.org/docs)
2.  **Prisma Documentation:** Relational schema design, transaction API, and advanced querying. (https://www.prisma.io/docs)
3.  **PostgreSQL Documentation:** Complex data concurrency and index performance. (https://www.postgresql.org/docs/)
4.  **AWS S3 Documentation:** Pre-signed URLs and object lifecycles. (https://docs.aws.amazon.com/s3)
5.  **Zod Documentation:** TypeScript-first schema declaration and validation. (https://zod.dev/)
6.  **Argon2 Documentation:** Cryptographic password hashing algorithms. (https://github.com/ranisalt/node-argon2)
7.  **JSON Web Tokens (JWT) / Jose:** Best practices for stateless authentication and token rotation. (https://jwt.io/introduction)
8.  **Docker Desktop & LocalStack:** Containerizing microservices and mocking AWS locally. (https://docs.docker.com/)
