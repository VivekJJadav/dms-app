"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface PendingApproval {
  approvalId: string;
  stageOrder: number;
  requiredRole: string;
  workflowName: string;
  document: {
    id: string;
    title: string;
    owner: { id: string; email: string };
    status: string;
  };
  versionId: string;
  versionNumber: number;
  submittedAt: string;
}

interface PreviewFile {
  downloadUrl: string;
  contentType?: string | null;
  filename?: string | null;
  versionNumber: number;
}

interface Toast {
  id: number;
  message: string;
  type: string;
}

export default function ApprovalsPage() {
  const router = useRouter();
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [previewApproval, setPreviewApproval] = useState<PendingApproval | null>(null);
  const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const addToast = useCallback((message: string, type = "info") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 4000);
  }, []);

  const fetchApprovals = useCallback(async () => {
    try {
      const res = await fetch("/api/approvals");
      const data = await res.json();
      if (data.success) {
        setApprovals(data.data);
      }
    } catch {
      addToast("Failed to load approvals", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchApprovals();
  }, [fetchApprovals]);

  async function handleAction(approvalId: string, action: "approve" | "reject") {
    const comment = prompt(action === "approve" ? "Approval comment (optional):" : "Rejection reason:");
    if (action === "reject" && comment === null) {
      return;
    }

    try {
      const csrfToken = getCookie("csrf-token");
      const res = await fetch(`/api/approvals/${approvalId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { "x-csrf-token": csrfToken } : {}),
        },
        body: JSON.stringify({ action, comment: comment || undefined }),
      });
      const data = await res.json();

      if (data.success) {
        addToast(
          action === "approve"
            ? data.data.action === "completed"
              ? "Document fully approved"
              : "Stage approved"
            : "Stage rejected",
          action === "approve" ? "success" : "warning"
        );
        fetchApprovals();
      } else {
        addToast(data.error || "Action failed", "error");
      }
    } catch {
      addToast("Action failed", "error");
    }
  }

  async function handlePreview(approval: PendingApproval) {
    setPreviewApproval(approval);
    setPreviewFile(null);
    setPreviewError(null);
    setPreviewLoading(true);

    try {
      const res = await fetch(`/api/documents/download/${approval.versionId}`);
      const data = await res.json();

      if (data.success) {
        setPreviewFile({
          ...data.data,
          versionNumber: approval.versionNumber,
        });
      } else {
        setPreviewError(data.error || "Preview is unavailable for this document.");
      }
    } catch {
      setPreviewError("Preview is unavailable right now.");
    } finally {
      setPreviewLoading(false);
    }
  }

  function closePreview() {
    setPreviewApproval(null);
    setPreviewFile(null);
    setPreviewError(null);
    setPreviewLoading(false);
  }

  return (
    <>
      <section className="glass-panel rounded-[2rem] p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.34em] text-cyan-300/70">Approvals</div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">Review queue</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
              Handle pending approvals with less clutter and more emphasis on stage context.
            </p>
          </div>
          <div className="rounded-full border border-amber-400/20 bg-amber-400/10 px-4 py-2 text-sm text-amber-100">
            {loading ? "Syncing..." : `${approvals.length} pending`}
          </div>
        </div>
      </section>

      <section className="glass-panel mt-6 rounded-[2rem] p-4 sm:p-5">
        {loading ? (
          <EmptyCard title="Loading approvals" description="Fetching tasks waiting for your review..." />
        ) : approvals.length === 0 ? (
          <EmptyCard title="All caught up" description="No documents are waiting for your approval right now." />
        ) : (
          <div className="grid gap-4">
            {approvals.map((approval) => (
              <div key={approval.approvalId} className="rounded-[1.75rem] border border-white/10 bg-slate-950/60 p-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0 flex-1">
                    <button className="text-left text-xl font-medium text-white" onClick={() => router.push(`/dashboard/documents/${approval.document.id}`)}>
                      {approval.document.title}
                    </button>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Chip>{approval.workflowName}</Chip>
                      <Chip>Stage {approval.stageOrder}</Chip>
                      <Chip>{approval.requiredRole}</Chip>
                    </div>
                    <div className="mt-4 grid gap-3 text-sm text-slate-400 sm:grid-cols-2 xl:grid-cols-3">
                      <div>Owner: {approval.document.owner.email}</div>
                      <div>Status: {approval.document.status}</div>
                      <div>Submitted: {formatDate(approval.submittedAt)}</div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      className="rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-2.5 text-sm text-cyan-50 transition hover:bg-cyan-300/20"
                      onClick={() => handlePreview(approval)}
                    >
                      Preview
                    </button>
                    <button
                      className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-100 transition hover:bg-emerald-500/20"
                      onClick={() => handleAction(approval.approvalId, "approve")}
                    >
                      Approve
                    </button>
                    <button
                      className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-100 transition hover:bg-rose-500/20"
                      onClick={() => handleAction(approval.approvalId, "reject")}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {previewApproval ? (
        <DocumentPreviewModal
          approval={previewApproval}
          previewFile={previewFile}
          loading={previewLoading}
          error={previewError}
          onClose={closePreview}
          onOpenDetail={() => router.push(`/dashboard/documents/${previewApproval.document.id}`)}
        />
      ) : null}
      <ToastStack toasts={toasts} />
    </>
  );
}

function DocumentPreviewModal({
  approval,
  previewFile,
  loading,
  error,
  onClose,
  onOpenDetail,
}: {
  approval: PendingApproval;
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
      <div className="glass-panel flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-[2rem]" onClick={(event) => event.stopPropagation()}>
        <div className="flex flex-col gap-4 border-b border-white/10 px-6 py-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-cyan-300/70">Approval preview</div>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-white">{approval.document.title}</h3>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
              <Chip>{approval.workflowName}</Chip>
              <Chip>Stage {approval.stageOrder}</Chip>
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
            <PreviewFallback message="This file type cannot be embedded here yet. Use Open file to view the original document." />
          ) : previewKind === "image" ? (
            <div className="flex h-full min-h-[420px] items-center justify-center overflow-auto p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewUrl} alt={previewFile?.filename || approval.document.title} className="max-h-full max-w-full rounded-[1.5rem] border border-white/10 object-contain shadow-2xl" />
            </div>
          ) : (
            <iframe title={`${approval.document.title} preview`} src={previewUrl} className="h-full min-h-[420px] w-full" />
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

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">{children}</span>;
}

function EmptyCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-white/10 bg-slate-950/40 px-6 py-10 text-center">
      <div className="h-14 w-14 rounded-2xl border border-cyan-300/20 bg-cyan-400/10" />
      <h3 className="mt-5 text-xl font-medium text-white">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">{description}</p>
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
