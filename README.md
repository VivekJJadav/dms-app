# Enterprise Document Management System

A full-stack document management platform built with Next.js, Prisma, PostgreSQL, and S3-compatible object storage. The system is designed for secure document handling, version tracking, branch-based editing, approval workflows, and auditability in enterprise environments.

**Live Application:** [https://dms-app-eight.vercel.app/](https://dms-app-eight.vercel.app/)

## Overview

This project goes beyond basic file upload and storage. It models documents as versioned assets with workflow state, approval history, branch support, and role-based access control.

Core capabilities include:

- Secure authentication with JWT-based sessions and refresh token rotation
- Role-based access control for admins, managers, and employees
- Document upload via pre-signed URLs
- Multi-version document history
- Branch-based editing and restore flows
- Workflow templates with ordered approval stages
- Audit logging for traceability
- Full-stack dashboard built with the Next.js App Router
- PostgreSQL for relational data and MinIO/S3-compatible storage for files

## Tech Stack

- Next.js 16
- React 19
- TypeScript
- Prisma ORM
- PostgreSQL
- MinIO / AWS S3-compatible object storage
- JWT authentication
- Argon2 password hashing
- Zod validation
- Docker Compose

## Features

### Authentication and Access Control
- Email/password login
- Google OAuth route support
- Access token and refresh token flow
- Role and permission model for protected actions

### Document Management
- Create and upload documents through signed storage URLs
- Track document metadata and extracted content
- Maintain multiple versions per branch
- Restore old versions without losing history

### Branching and Versioning
- Each document can have multiple branches
- Versions are scoped per branch
- A `main` branch acts as the default working branch
- Restore creates a new version that points back to prior content

### Approval Workflows
- Reusable workflow templates
- Ordered stages with required approver roles
- Approval progression tied to document versions
- Final document state moves through `Draft`, `Pending`, `Approved`, `Rejected`, and `Archived`

### Auditing
- Records system activity by user, action, entity type, and timestamp
- Useful for compliance, traceability, and debugging operational flows

## Architecture

The app follows a service-oriented backend structure inside the Next.js App Router.

- `src/app/api/*`
  Route handlers for auth, documents, workflows, approvals, search, health checks, and user activity
- `src/services/*`
  Core business logic such as document handling, approval progression, authentication, S3 access, and audit logging
- `src/lib/*`
  Shared helpers for auth, Prisma, validation, password utilities, and document metadata
- `prisma/*`
  Relational schema and database seed script

A key design choice is that the application server does not stream document binaries directly. Instead, it generates short-lived pre-signed upload and download URLs for S3-compatible storage. This reduces server load and keeps file transfer logic scalable.

## Data Model Summary

The Prisma schema is organized into four main areas:

### 1. Auth and RBAC
- `User`
- `Role`
- `Permission`
- `RolePermission`
- `RefreshToken`

### 2. Document Domain
- `Document`
- `Branch`
- `DocumentVersion`

### 3. Workflow Engine
- `WorkflowTemplate`
- `WorkflowStage`
- `Approval`

### 4. Audit
- `AuditLog`

## Local Development

### Prerequisites

- Node.js 20+
- npm
- Docker and Docker Compose

### 1. Install dependencies

```bash
npm install
