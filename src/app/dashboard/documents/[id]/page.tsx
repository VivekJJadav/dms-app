"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

interface DocumentDetail {
  id: string;
  title: string;
  documentType: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; email: string };
  currentBranch: { id: string; name: string } | null;
  branches: { id: string; name: string; createdAt: string }[];
  workflowTemplate: { id: string; name: string; documentType: string | null } | null;
}

interface Version {
  id: string;
  versionNumber: number;
  contentHash: string | null;
  createdAt: string;
  creator: { id: string; email: string };
}

interface PreviewFile {
  downloadUrl: string;
  contentType?: string | null;
  filename?: string | null;
  versionNumber: number;
}

interface ApprovalStage {
  stageId: string;
  stageOrder: number;
  requiredRole: { name: string };
  status: string;
  approvalId: string | null;
  approvedBy: { email: string } | null;
  comment: string | null;
  createdAt: string | null;
}

interface ApprovalProgress {
  workflowName: string;
  documentStatus: string;
  isOwner: boolean;
  stages: ApprovalStage[];
}

interface Toast {
  id: number;
  message: string;
  type: string;
}

export default function DocumentDetailPage() {
  const router = useRouter();
  const params = useParams();
  const docId = params.id as string;

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeBranch, setActiveBranch] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [approvalProgress, setApprovalProgress] = useState<ApprovalProgress | null>(null);
  const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const addToast = useCallback((message: string, type = "info") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 4000);
  }, []);

  const fetchDocument = useCallback(() => {
    fetch(`/api/documents/${docId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setDoc(data.data);
          setActiveBranch(data.data.currentBranch?.id || data.data.branches[0]?.id || null);
        } else {
          addToast(data.error || "Document not found", "error");
        }
      })
      .catch(() => addToast("Failed to load document", "error"))
      .finally(() => setLoading(false));
  }, [addToast, docId]);

  const fetchApprovalProgress = useCallback(() => {
    fetch(`/api/documents/${docId}/submit`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setApprovalProgress(data.data);
        }
      })
      .catch(() => {});
  }, [docId]);

  useEffect(() => {
    fetchDocument();
    fetchApprovalProgress();
  }, [fetchApprovalProgress, fetchDocument]);

  useEffect(() => {
    if (!activeBranch) {
      return;
    }

    let cancelled = false;

    const loadVersions = async () => {
      setVersionsLoading(true);
      try {
        const response = await fetch(`/api/documents/${docId}/branches/${activeBranch}/versions`);
        const data = await response.json();
        if (!cancelled && data.success) {
          setVersions(data.data);
        }
      } catch {
        if (!cancelled) {
          addToast("Failed to load versions", "error");
        }
      } finally {
        if (!cancelled) {
          setVersionsLoading(false);
        }
      }
    };

    void loadVersions();

    return () => {
      cancelled = true;
    };
  }, [activeBranch, addToast, docId]);

  async function handleDownload(versionId: string) {
    try {
      const res = await fetch(`/api/documents/download/${versionId}`);
      const data = await res.json();
      if (data.success) {
        window.open(data.data.downloadUrl, "_blank");
      } else {
        addToast(data.error || "Download failed", "error");
      }
    } catch {
      addToast("Download failed", "error");
    }
  }

  async function handlePreview(version: Version) {
    setPreviewFile(null);
    setPreviewError(null);
    setPreviewLoading(true);

    try {
      const res = await fetch(`/api/documents/download/${version.id}`);
      const data = await res.json();
      if (data.success) {
        setPreviewFile({
          ...data.data,
          versionNumber: version.versionNumber,
        });
      } else {
        setPreviewError(data.error || "Preview is unavailable for this version.");
      }
    } catch {
      setPreviewError("Preview is unavailable right now.");
    } finally {
      setPreviewLoading(false);
    }
  }

  function closePreview() {
    setPreviewFile(null);
    setPreviewError(null);
    setPreviewLoading(false);
  }

  async function handleCreateBranch(name: string) {
    try {
      const res = await fetch(`/api/documents/${docId}/branches`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrf() ? { "x-csrf-token": csrf()! } : {}),
        },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (data.success) {
        addToast(`Branch "${name}" created`, "success");
        setShowBranchModal(false);
        fetchDocument();
        setActiveBranch(data.data.branch.id);
      } else {
        addToast(data.error || "Failed to create branch", "error");
      }
    } catch {
      addToast("Failed to create branch", "error");
    }
  }

  async function handleSubmitForApproval() {
    try {
      const res = await fetch(`/api/documents/${docId}/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrf() ? { "x-csrf-token": csrf()! } : {}),
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data.success) {
        addToast("Document submitted for approval", "success");
        fetchDocument();
        fetchApprovalProgress();
      } else {
        addToast(data.error || "Submission failed", "error");
      }
    } catch {
      addToast("Submission failed", "error");
    }
  }

  async function handleApprovalAction(approvalId: string, action: "approve" | "reject", comment?: string) {
    try {
      const res = await fetch(`/api/approvals/${approvalId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrf() ? { "x-csrf-token": csrf()! } : {}),
        },
        body: JSON.stringify({ action, comment }),
      });
      const data = await res.json();
      if (data.success) {
        addToast(action === "approve" ? "Stage approved" : "Stage rejected", action === "approve" ? "success" : "warning");
        fetchDocument();
        fetchApprovalProgress();
      } else {
        addToast(data.error || "Action failed", "error");
      }
    } catch {
      addToast("Action failed", "error");
    }
  }

  if (loading) {
    return (
      <div className="glass-panel rounded-[2rem] p-6">
        <div className="flex min-h-[320px] items-center justify-center text-slate-400">Loading document...</div>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="glass-panel rounded-[2rem] p-6">
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 text-center">
          <h2 className="text-2xl font-semibold text-white">Document not found</h2>
          <button
            className="rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-2.5 text-sm text-cyan-50 transition hover:bg-cyan-300/20"
            onClick={() => router.push("/dashboard")}
          >
            Back to documents
          </button>
        </div>
      </div>
    );
  }

  const canSubmit = (doc.status === "Draft" || doc.status === "Rejected") && Boolean(doc.workflowTemplate);

  return (
    <>
      <section className="glass-panel rounded-[2rem] p-5 sm:p-6">
        <button className="text-sm text-cyan-300 transition hover:text-cyan-100" onClick={() => router.push("/dashboard")}>
          ← Back to documents
        </button>

        <div className="mt-5 flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.34em] text-cyan-300/70">Document detail</div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">{doc.title}</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              <StatusBadge status={doc.status} />
              <Chip>{doc.owner.email}</Chip>
              {doc.documentType ? <Chip>{doc.documentType}</Chip> : null}
              {doc.workflowTemplate ? <Chip>{doc.workflowTemplate.name}</Chip> : null}
              <Chip>Created {formatDate(doc.createdAt)}</Chip>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {canSubmit ? (
              <button
                className="rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-2.5 text-sm text-cyan-50 transition hover:bg-cyan-300/20"
                onClick={handleSubmitForApproval}
              >
                {doc.status === "Rejected" ? "Resubmit for approval" : "Submit for approval"}
              </button>
            ) : null}
            <button
              className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-200 transition hover:border-cyan-300/30"
              onClick={() => setShowBranchModal(true)}
            >
              New branch
            </button>
          </div>
        </div>
      </section>

      {!doc.workflowTemplate ? (
        <section className="glass-panel mt-6 rounded-[2rem] p-5 sm:p-6">
          <div className="rounded-[1.5rem] border border-amber-400/20 bg-amber-500/10 px-4 py-4 text-sm text-amber-100">
            No workflow is mapped to this document yet. Assign a workflow to its document type in the Workflows page before submitting it.
          </div>
        </section>
      ) : null}

      {approvalProgress ? (
        <section className="glass-panel mt-6 rounded-[2rem] p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Approval pipeline</div>
              <h3 className="mt-2 text-xl font-medium text-white">{approvalProgress.workflowName}</h3>
            </div>
            <StatusBadge status={approvalProgress.documentStatus} />
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {approvalProgress.stages.map((stage) => (
              <div key={stage.stageId} className="rounded-[1.5rem] border border-white/10 bg-slate-950/60 p-4">
                <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-500">Stage {stage.stageOrder}</div>
                <div className="mt-3 text-base font-medium text-white">{stage.requiredRole.name}</div>
                <div className="mt-2">
                  <StageStatus status={stage.status} approvedBy={stage.approvedBy?.email} />
                </div>
                {stage.comment ? <div className="mt-3 text-sm italic text-slate-400">&quot;{stage.comment}&quot;</div> : null}
                {stage.status === "Pending" && stage.approvalId && !approvalProgress.isOwner ? (
                  <div className="mt-4 flex gap-2">
                    <button
                      className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100 transition hover:bg-emerald-500/20"
                      onClick={() => {
                        const comment = prompt("Approval comment (optional):");
                        handleApprovalAction(stage.approvalId!, "approve", comment || undefined);
                      }}
                    >
                      Approve
                    </button>
                    <button
                      className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-100 transition hover:bg-rose-500/20"
                      onClick={() => {
                        const comment = prompt("Rejection reason:");
                        if (comment !== null) {
                          handleApprovalAction(stage.approvalId!, "reject", comment || undefined);
                        }
                      }}
                    >
                      Reject
                    </button>
                  </div>
                ) : stage.status === "Pending" && stage.approvalId && approvalProgress.isOwner ? (
                  <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[10px] text-slate-500">
                    You cannot approve your own document.
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="glass-panel mt-6 rounded-[2rem] p-5 sm:p-6">
        <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Branches</div>
        <div className="mt-4 flex flex-wrap gap-2">
          {doc.branches.map((branch) => (
            <button
              key={branch.id}
              className={[
                "rounded-full border px-4 py-2 text-xs uppercase tracking-[0.18em] transition",
                activeBranch === branch.id
                  ? "border-cyan-300/30 bg-cyan-400/15 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100",
              ].join(" ")}
              onClick={() => setActiveBranch(branch.id)}
            >
              {branch.name}
            </button>
          ))}
        </div>
      </section>

      <section className="glass-panel mt-6 rounded-[2rem] p-4 sm:p-5">
        <div className="mb-4">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Version history</div>
          <h3 className="mt-2 text-xl font-medium text-white">
            {doc.branches.find((branch) => branch.id === activeBranch)?.name || "Selected branch"}
          </h3>
        </div>

        {versionsLoading ? (
          <div className="flex min-h-[220px] items-center justify-center rounded-[1.5rem] border border-dashed border-white/10 bg-slate-950/40 text-slate-400">
            Loading versions...
          </div>
        ) : versions.length === 0 ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-white/10 bg-slate-950/40 px-6 text-center">
            <div className="text-xl font-medium text-white">No versions yet</div>
            <p className="mt-2 text-sm text-slate-400">Upload a file to create the first version.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-slate-950/60">
            <div className="hidden grid-cols-[0.6fr_1.1fr_1fr_1.1fr] gap-4 border-b border-white/10 px-5 py-4 font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500 lg:grid">
              <span>Version</span>
              <span>Created by</span>
              <span>Created at</span>
              <span>Action</span>
            </div>
            <div className="divide-y divide-white/10">
              {versions.map((version) => (
                <div key={version.id} className="grid gap-3 px-5 py-5 lg:grid-cols-[0.6fr_1.1fr_1fr_1.1fr] lg:items-center">
                  <div className="text-base font-medium text-white">v{version.versionNumber}</div>
                  <div className="text-sm text-slate-300">{version.creator.email}</div>
                  <div className="text-sm text-slate-500">{formatDate(version.createdAt)}</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-200 transition hover:border-cyan-300/30 hover:text-white"
                      onClick={() => handlePreview(version)}
                    >
                      Preview
                    </button>
                    <button
                      className="rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-2 text-sm text-cyan-50 transition hover:bg-cyan-300/20"
                      onClick={() => handleDownload(version.id)}
                    >
                      Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {showBranchModal ? <BranchModal onClose={() => setShowBranchModal(false)} onCreate={handleCreateBranch} /> : null}
      {previewFile || previewLoading || previewError ? (
        <DocumentPreviewModal
          documentTitle={doc.title}
          previewFile={previewFile}
          loading={previewLoading}
          error={previewError}
          onClose={closePreview}
        />
      ) : null}
      <ToastStack toasts={toasts} />
    </>
  );
}

function DocumentPreviewModal({
  documentTitle,
  previewFile,
  loading,
  error,
  onClose,
}: {
  documentTitle: string;
  previewFile: PreviewFile | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}) {
  const resolvedContentType =
    previewFile?.contentType ||
    (previewFile?.filename ? detectMimeType(previewFile.filename) : undefined);
  const previewUrl = getPreviewUrl(previewFile?.downloadUrl, resolvedContentType);
  const previewKind = getPreviewKind(resolvedContentType, previewUrl !== previewFile?.downloadUrl);
  const canEmbed = Boolean(previewUrl && previewKind);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-4 py-6 backdrop-blur-md" onClick={onClose}>
      <div className="glass-panel flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-[2rem]" onClick={(event) => event.stopPropagation()}>
        <div className="flex flex-col gap-4 border-b border-white/10 px-6 py-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-cyan-300/70">Document preview</div>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-white">{documentTitle}</h3>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
              {previewFile ? <Chip>Version v{previewFile.versionNumber}</Chip> : null}
              {previewFile?.filename ? <Chip>{previewFile.filename}</Chip> : null}
              {resolvedContentType ? <Chip>{resolvedContentType}</Chip> : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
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
            <PreviewFallback message="This file type cannot be embedded here yet. Use Open file to view the original document." />
          ) : previewKind === "image" ? (
            <div className="flex h-full min-h-[420px] items-center justify-center overflow-auto p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewUrl} alt={previewFile?.filename || documentTitle} className="max-h-full max-w-full rounded-[1.5rem] border border-white/10 object-contain shadow-2xl" />
            </div>
          ) : (
            <iframe title={`${documentTitle} preview`} src={previewUrl} className="h-full min-h-[420px] w-full" />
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

function BranchModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState("");

  return (
    <ModalShell title="Create branch" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(name);
        }}
      >
        <div>
          <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Branch name</label>
          <input
            className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40"
            type="text"
            placeholder="feature-review"
            pattern="^[a-z0-9\\-]+$"
            title="Lowercase letters, numbers, and hyphens only"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
          <p className="mt-2 text-xs text-slate-500">Lowercase alphanumeric with hyphens only.</p>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-2.5 text-sm text-cyan-50 transition hover:bg-cyan-300/20 disabled:opacity-50"
            disabled={!name}
          >
            Create
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ModalShell({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 px-4 backdrop-blur-md" onClick={onClose}>
      <div className="glass-panel w-full max-w-2xl rounded-[2rem] p-6" onClick={(e) => e.stopPropagation()}>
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

function StageStatus({ status, approvedBy }: { status: string; approvedBy?: string }) {
  if (status === "Approved") {
    return <span className="text-sm text-emerald-200">Approved {approvedBy ? `by ${approvedBy}` : ""}</span>;
  }
  if (status === "Pending") {
    return <span className="text-sm text-amber-200">Waiting for review</span>;
  }
  if (status === "Rejected") {
    return <span className="text-sm text-rose-200">Rejected</span>;
  }
  return <span className="text-sm text-slate-500">Not started</span>;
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
              : toast.type === "warning"
                ? "border-amber-400/20 bg-amber-500/10 text-amber-100"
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
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? match[2] : undefined;
}

function csrf() {
  return getCookie("csrf-token");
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
