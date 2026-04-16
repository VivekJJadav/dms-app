"use client";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DOCUMENT_TYPES } from "@/lib/document-types";

interface Document {
  id: string;
  title: string;
  documentType: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; email: string };
  currentBranch: { id: string; name: string } | null;
  workflowTemplate?: { id: string; name: string; documentType: string | null } | null;
}

interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface Toast {
  id: number;
  message: string;
  type: string;
}

interface VersionRecord {
  id: string;
  versionNumber: number;
}

interface PreviewFile {
  downloadUrl: string;
  contentType?: string | null;
  filename?: string | null;
  versionNumber: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [previewDocument, setPreviewDocument] = useState<Document | null>(null);
  const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const addToast = useCallback((message: string, type: string = "info") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 4000);
  }, []);

  const fetchDocuments = useCallback(
    async (page = 1) => {
      try {
        const csrfToken = getCookie("csrf-token");
        const headers: Record<string, string> = {};
        if (csrfToken) headers["x-csrf-token"] = csrfToken;

        const res = await fetch(`/api/documents?page=${page}`, { headers });

        if (res.status === 401) {
          router.push("/login");
          return;
        }

        const data = await res.json();
        if (data.success) {
          setDocuments(data.data.documents);
          setPagination(data.data.pagination);
        }
      } catch {
        addToast("Failed to load documents", "error");
      } finally {
        setLoading(false);
      }
    },
    [addToast, router]
  );

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  async function handleDelete(docId: string) {
    if (!confirm("Are you sure you want to delete this document?")) {
      return;
    }

    try {
      const csrfToken = getCookie("csrf-token");
      const headers: Record<string, string> = {};
      if (csrfToken) headers["x-csrf-token"] = csrfToken;

      const res = await fetch(`/api/documents/${docId}`, {
        method: "DELETE",
        headers,
      });

      const data = await res.json();
      if (data.success) {
        addToast("Document deleted", "success");
        fetchDocuments();
      } else {
        addToast(data.error || "Delete failed", "error");
      }
    } catch {
      addToast("Delete failed", "error");
    }
  }

  const closePreview = useCallback(() => {
    setPreviewDocument(null);
    setPreviewFile(null);
    setPreviewError(null);
    setPreviewLoading(false);
  }, []);

  const openPreview = useCallback(
    async (doc: Document) => {
      setPreviewDocument(doc);
      setPreviewFile(null);
      setPreviewError(null);
      setPreviewLoading(true);

      if (!doc.currentBranch?.id) {
        setPreviewError("This document does not have an active branch to preview yet.");
        setPreviewLoading(false);
        return;
      }

      try {
        const csrfToken = getCookie("csrf-token");
        const headers: Record<string, string> = {};
        if (csrfToken) headers["x-csrf-token"] = csrfToken;

        const versionRes = await fetch(`/api/documents/${doc.id}/branches/${doc.currentBranch.id}/versions`, { headers });
        if (versionRes.status === 401) {
          router.push("/login");
          return;
        }

        const versionData = await versionRes.json();
        const latestVersion = (versionData.data as VersionRecord[] | undefined)?.[0];

        if (!versionData.success || !latestVersion) {
          setPreviewError(versionData.error || "No uploaded version is available to preview.");
          return;
        }

        const previewRes = await fetch(`/api/documents/download/${latestVersion.id}`, { headers });
        if (previewRes.status === 401) {
          router.push("/login");
          return;
        }

        const previewData = await previewRes.json();
        if (!previewData.success) {
          setPreviewError(previewData.error || "Preview is unavailable for this document.");
          return;
        }

        setPreviewFile({
          ...previewData.data,
          versionNumber: latestVersion.versionNumber,
        });
      } catch {
        setPreviewError("Preview is unavailable right now.");
      } finally {
        setPreviewLoading(false);
      }
    },
    [router]
  );

  function handleDocumentKeyDown(event: KeyboardEvent<HTMLDivElement>, doc: Document) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void openPreview(doc);
    }
  }

  const draftCount = documents.filter((document) => document.status === "Draft").length;
  const approvedCount = documents.filter((document) => document.status === "Approved").length;
  const pendingCount = documents.filter((document) => document.status === "Pending").length;

  return (
    <>
      <section className="glass-panel rounded-[2rem] p-5 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.34em] text-cyan-300/70">Documents</div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Operational library</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
              Review active files, monitor approval states, and open branch histories from one minimal control surface.
            </p>
          </div>

          <button
            className="rounded-2xl border border-cyan-300/30 bg-cyan-400/15 px-5 py-3 text-sm font-medium text-cyan-50 transition hover:border-cyan-200/40 hover:bg-cyan-300/20"
            onClick={() => setShowUploadModal(true)}
          >
            + New Document
          </button>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Total documents" value={String(pagination?.total ?? 0)} tone="cyan" />
          <MetricCard label="Draft queue" value={String(draftCount)} tone="slate" />
          <MetricCard label="Pending approvals" value={String(pendingCount)} tone="amber" />
          <MetricCard label="Approved" value={String(approvedCount)} tone="emerald" />
        </div>
      </section>

      <section className="glass-panel mt-6 rounded-[2rem] p-4 sm:p-5">
        {loading ? (
          <EmptyState title="Loading documents" description="Synchronizing your document grid..." />
        ) : documents.length === 0 ? (
          <EmptyState
            title="No documents yet"
            description="Upload your first file to initialize the workspace."
            action={
              <button
                className="rounded-2xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-3 text-sm text-cyan-50 transition hover:bg-cyan-300/20"
                onClick={() => setShowUploadModal(true)}
              >
                Upload document
              </button>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-slate-950/60">
            <div className="hidden grid-cols-[1.5fr_0.8fr_0.8fr_1.2fr_0.9fr_0.9fr] gap-4 border-b border-white/10 px-5 py-4 font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500 lg:grid">
              <span>Title</span>
              <span>Status</span>
              <span>Branch</span>
              <span>Owner</span>
              <span>Updated</span>
              <span>Actions</span>
            </div>

            <div className="divide-y divide-white/10">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="grid cursor-pointer gap-4 px-5 py-5 transition hover:bg-white/[0.03] focus:outline-none focus-visible:bg-white/[0.03] focus-visible:ring-2 focus-visible:ring-cyan-300/40 lg:grid-cols-[1.5fr_0.8fr_0.8fr_1.2fr_0.9fr_0.9fr] lg:items-center"
                  role="button"
                  tabIndex={0}
                  onClick={() => void openPreview(doc)}
                  onKeyDown={(event) => handleDocumentKeyDown(event, doc)}
                >
                  <div>
                    <div className="text-base font-medium text-white">{doc.title}</div>
                    <div className="mt-1 text-xs text-slate-500 lg:hidden">Created {formatDate(doc.createdAt)}</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {doc.documentType ? <Chip>{doc.documentType}</Chip> : null}
                      {doc.workflowTemplate?.name ? <Chip>{doc.workflowTemplate.name}</Chip> : null}
                    </div>
                    <div className="mt-2 text-[11px] uppercase tracking-[0.24em] text-cyan-300/60">Click to preview</div>
                  </div>
                  <div>
                    <StatusBadge status={doc.status} />
                  </div>
                  <div className="text-sm text-slate-300">{doc.currentBranch?.name || "Primary"}</div>
                  <div className="truncate text-sm text-slate-400">{doc.owner.email}</div>
                  <div className="text-sm text-slate-500">{formatDate(doc.updatedAt)}</div>
                  <div className="flex gap-2">
                    <button
                      className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 transition hover:border-cyan-300/30 hover:text-white"
                      onClick={(event) => {
                        event.stopPropagation();
                        router.push(`/dashboard/documents/${doc.id}`);
                      }}
                    >
                      View
                    </button>
                    <button
                      className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 transition hover:bg-rose-500/20"
                      onClick={(event) => {
                        event.stopPropagation();
                        handleDelete(doc.id);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {pagination && pagination.totalPages > 1 ? (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 px-5 py-4 sm:flex-row">
                <button
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-200 transition hover:border-cyan-300/30 disabled:opacity-40"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchDocuments(pagination.page - 1)}
                >
                  Previous
                </button>
                <div className="font-mono text-xs uppercase tracking-[0.24em] text-slate-500">
                  Page {pagination.page} of {pagination.totalPages}
                </div>
                <button
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-200 transition hover:border-cyan-300/30 disabled:opacity-40"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchDocuments(pagination.page + 1)}
                >
                  Next
                </button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {showUploadModal ? (
        <UploadModal
          onClose={() => setShowUploadModal(false)}
          onSuccess={(message) => {
            setShowUploadModal(false);
            addToast(message || "Document uploaded and submitted for approval.", "success");
            fetchDocuments();
          }}
          onError={(message) => addToast(message, "error")}
        />
      ) : null}

      {previewDocument ? (
        <DocumentPreviewModal
          document={previewDocument}
          previewFile={previewFile}
          loading={previewLoading}
          error={previewError}
          onClose={closePreview}
          onOpenDetail={() => router.push(`/dashboard/documents/${previewDocument.id}`)}
        />
      ) : null}

      <ToastStack toasts={toasts} />
    </>
  );
}

function UploadModal({
  onClose,
  onSuccess,
  onError,
}: {
  onClose: () => void;
  onSuccess: (message?: string) => void;
  onError: (msg: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [documentType, setDocumentType] = useState<(typeof DOCUMENT_TYPES)[number]>(DOCUMENT_TYPES[0]);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [step, setStep] = useState<"form" | "uploading" | "confirming" | "submitting">("form");

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      return;
    }

    setUploading(true);
    setStep("uploading");
    const csrfToken = getCookie("csrf-token");
    const jsonHeaders: Record<string, string> = { "Content-Type": "application/json" };
    if (csrfToken) {
      jsonHeaders["x-csrf-token"] = csrfToken;
    }
    const mimeType = file.type || detectMimeType(file.name) || "application/octet-stream";

    try {
      const createRes = await fetch("/api/documents", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ title, documentType, filename: file.name, contentType: mimeType, fileSize: file.size }),
      });
      const createData = await createRes.json();
      if (!createData.success) {
        onError(createData.error || "Failed to create document");
        setUploading(false);
        setStep("form");
        return;
      }

      const { documentId, branchId, s3Key, uploadUrl } = createData.data;

      let uploadOk = false;
      if (uploadUrl) {
        try {
          const directUploadRes = await fetch(uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": mimeType },
            body: file,
          });
          uploadOk = directUploadRes.ok;
        } catch {
          uploadOk = false;
        }
      }

      if (!uploadOk) {
        const uploadHeaders: Record<string, string> = { "x-s3-key": s3Key, "x-content-type": mimeType };
        if (csrfToken) {
          uploadHeaders["x-csrf-token"] = csrfToken;
        }

        const uploadRes = await fetch("/api/documents/upload", { method: "POST", headers: uploadHeaders, body: file });
        if (!uploadRes.ok) {
          let uploadError = "Failed to upload";
          const responseText = await uploadRes.text();
          if (responseText) {
            try {
              const parsed = JSON.parse(responseText) as { error?: string };
              uploadError = parsed.error || uploadError;
            } catch {
              uploadError = responseText;
            }
          }
          onError(uploadError);
          setUploading(false);
          setStep("form");
          return;
        }
      }

      setStep("confirming");
      const confirmHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (csrfToken) {
        confirmHeaders["x-csrf-token"] = csrfToken;
      }
      const confirmRes = await fetch("/api/documents/confirm", {
        method: "POST",
        headers: confirmHeaders,
        body: JSON.stringify({
          documentId,
          branchId,
          s3Key,
          metadata: { filename: file.name, contentType: mimeType, fileSize: file.size, documentType },
        }),
      });
      const confirmData = await confirmRes.json();

      if (!confirmData.success) {
        onError(confirmData.error || "Failed to confirm upload");
        setUploading(false);
        setStep("form");
        return;
      }

      setStep("submitting");
      const submitRes = await fetch(`/api/documents/${documentId}/submit`, {
        method: "POST",
        headers: confirmHeaders,
        body: JSON.stringify({}),
      });
      const submitData = await submitRes.json();

      if (submitData.success) {
        onSuccess("Document uploaded and sent to the approval queue.");
        return;
      }

      onError(submitData.error || "Document uploaded, but submission to the approval queue failed.");
      setUploading(false);
      setStep("form");
    } catch {
      onError("Upload failed");
      setUploading(false);
      setStep("form");
    }
  }

  return (
    <ModalShell title="Create document" onClose={onClose}>
      <form className="space-y-5" onSubmit={handleUpload}>
        <div>
          <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Document title</label>
          <input
            className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40"
            type="text"
            placeholder="Quarterly Compliance Report"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div>
          <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">File</label>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-white/15 bg-slate-950/60 px-6 py-10 text-center transition hover:border-cyan-300/30 hover:bg-cyan-400/5">
            <span className="text-sm text-slate-200">{file ? file.name : "Select a file to upload"}</span>
            <span className="mt-2 text-xs text-slate-500">
              {file ? `${Math.round(file.size / 1024)} KB` : "Click to browse local files"}
            </span>
            <input className="hidden" type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
          </label>
        </div>

        <div>
          <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Document type</label>
          <select
            className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition focus:border-cyan-300/40"
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value as (typeof DOCUMENT_TYPES)[number])}
            disabled={uploading}
            required
          >
            {DOCUMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs leading-5 text-slate-500">We use the document type to assign the approval workflow automatically.</p>
        </div>

        {step !== "form" ? (
          <div className="rounded-2xl border border-cyan-300/15 bg-cyan-400/10 px-4 py-3 text-sm text-cyan-100">
            {step === "uploading"
              ? "Uploading file to secure storage..."
              : step === "confirming"
                ? "Confirming upload and creating first version..."
                : "Submitting the document into the approval queue..."}
          </div>
        ) : null}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 transition hover:border-white/20"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-2.5 text-sm text-cyan-50 transition hover:bg-cyan-300/20 disabled:opacity-50"
            disabled={uploading || !file}
          >
            {uploading ? "Processing..." : "Create"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function MetricCard({ label, value, tone }: { label: string; value: string; tone: "cyan" | "slate" | "amber" | "emerald" }) {
  const toneClasses = {
    cyan: "from-cyan-400/20 to-sky-400/5 text-cyan-200",
    slate: "from-white/10 to-white/[0.02] text-white",
    amber: "from-amber-400/20 to-transparent text-amber-200",
    emerald: "from-emerald-400/20 to-transparent text-emerald-200",
  };

  return (
    <div className={`rounded-[1.5rem] border border-white/10 bg-gradient-to-br ${toneClasses[tone]} px-5 py-5`}>
      <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-slate-500">{label}</div>
      <div className="mt-4 text-3xl font-semibold tracking-tight">{value}</div>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">{children}</span>;
}

function StatusBadge({ status }: { status: string }) {
  const classes =
    status === "Approved"
      ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
      : status === "Pending"
        ? "border-amber-400/20 bg-amber-400/10 text-amber-200"
        : status === "Rejected"
          ? "border-rose-400/20 bg-rose-500/10 text-rose-200"
          : "border-cyan-400/20 bg-cyan-400/10 text-cyan-200";

  return <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${classes}`}>{status}</span>;
}

function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-white/10 bg-slate-950/40 px-6 py-10 text-center">
      <div className="h-14 w-14 rounded-2xl border border-cyan-300/20 bg-cyan-400/10" />
      <h3 className="mt-5 text-xl font-medium text-white">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

function ModalShell({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 px-4 backdrop-blur-md" onClick={onClose}>
      <div className="glass-panel w-full max-w-xl rounded-[2rem] p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-cyan-300/70">Modal</div>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-white">{title}</h3>
          </div>
          <button className="rounded-full border border-white/10 px-3 py-1 text-sm text-slate-400 transition hover:text-white" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function DocumentPreviewModal({
  document,
  previewFile,
  loading,
  error,
  onClose,
  onOpenDetail,
}: {
  document: Document;
  previewFile: PreviewFile | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onOpenDetail: () => void;
}) {
  const resolvedContentType =
    previewFile?.contentType ||
    (previewFile?.filename ? detectMimeType(previewFile.filename) : undefined);
  const previewUrl = getPreviewUrl(previewFile?.downloadUrl, resolvedContentType);
  const previewKind = getPreviewKind(resolvedContentType, previewUrl !== previewFile?.downloadUrl);
  const canEmbed = Boolean(previewUrl && previewKind);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-4 py-6 backdrop-blur-md" onClick={onClose}>
      <div
        className="glass-panel flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-[2rem]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex flex-col gap-4 border-b border-white/10 px-6 py-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-cyan-300/70">Document preview</div>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-white">{document.title}</h3>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
              <Chip>{document.status}</Chip>
              {previewFile ? <Chip>Version v{previewFile.versionNumber}</Chip> : null}
              {previewFile?.filename ? <Chip>{previewFile.filename}</Chip> : null}
              {resolvedContentType ? <Chip>{resolvedContentType}</Chip> : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-200 transition hover:border-cyan-300/30 hover:text-white"
              onClick={onOpenDetail}
            >
              Open details
            </button>
            {previewFile?.downloadUrl ? (
              <button
                className="rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-2.5 text-sm text-cyan-50 transition hover:bg-cyan-300/20"
                onClick={() => window.open(previewFile.downloadUrl, "_blank", "noopener,noreferrer")}
              >
                Open file
              </button>
            ) : null}
            <button
              className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 transition hover:border-white/20"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        <div className="min-h-[420px] flex-1 overflow-hidden bg-slate-950/60">
          {loading ? (
            <div className="flex h-full min-h-[420px] items-center justify-center text-slate-400">Loading preview...</div>
          ) : error ? (
            <PreviewFallback message={error} />
          ) : !previewUrl ? (
            <PreviewFallback message="Preview is unavailable for this document." />
          ) : !canEmbed ? (
            <PreviewFallback message="This file type cannot be embedded yet. Use Open file to view the original document." />
          ) : previewKind === "image" ? (
            <div className="flex h-full min-h-[420px] items-center justify-center overflow-auto p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={previewFile?.filename || document.title}
                className="max-h-full max-w-full rounded-[1.5rem] border border-white/10 object-contain shadow-2xl"
              />
            </div>
          ) : (
            <iframe
              title={`${document.title} preview`}
              src={previewUrl}
              className="h-full min-h-[420px] w-full"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function PreviewFallback({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-[420px] flex-col items-center justify-center px-6 text-center">
      <div className="text-xl font-medium text-white">Preview unavailable</div>
      <p className="mt-3 max-w-lg text-sm leading-6 text-slate-400">{message}</p>
    </div>
  );
}

function ToastStack({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3">
      {toasts.map((toast) => {
        const tone =
          toast.type === "success"
            ? "border-emerald-400/20 bg-emerald-500/10 text-emerald-100"
            : toast.type === "error"
              ? "border-rose-400/20 bg-rose-500/10 text-rose-100"
              : "border-cyan-400/20 bg-cyan-500/10 text-cyan-100";

        return (
          <div key={toast.id} className={`rounded-2xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl ${tone}`}>
            {toast.message}
          </div>
        );
      })}
    </div>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? match[2] : undefined;
}

function detectMimeType(filename: string): string | undefined {
  const extension = filename.split(".").pop()?.toLowerCase();
  const types: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    md: "text/markdown",
    csv: "text/csv",
    json: "application/json",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
  };
  return extension ? types[extension] : undefined;
}

function getPreviewKind(contentType?: string | null, isEmbeddedOffice = false): "image" | "frame" | null {
  if (!contentType) {
    return null;
  }

  if (contentType.startsWith("image/")) {
    return "image";
  }

  if (
    contentType === "application/pdf" ||
    contentType.startsWith("text/") ||
    contentType === "application/json" ||
    isEmbeddedOffice
  ) {
    return "frame";
  }

  return null;
}

function getPreviewUrl(downloadUrl?: string | null, contentType?: string | null) {
  if (!downloadUrl) {
    return null;
  }

  if (
    contentType === "application/msword" ||
    contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    contentType === "application/vnd.ms-powerpoint" ||
    contentType === "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    if (!isPublicHttpUrl(downloadUrl)) {
      return null;
    }

    return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(downloadUrl)}`;
  }

  return downloadUrl;
}

function isPublicHttpUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return false;
    }

    const host = url.hostname.toLowerCase();
    return !(
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    );
  } catch {
    return false;
  }
}
