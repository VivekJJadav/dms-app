"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { DOCUMENT_TYPES } from "@/lib/document-types";

interface Role {
  id: string;
  name: string;
  description: string | null;
}

interface Stage {
  id: string;
  stageOrder: number;
  requiredRole: { id: string; name: string };
}

interface WorkflowTemplate {
  id: string;
  name: string;
  description: string | null;
  documentType: string | null;
  stages: Stage[];
  _count: { documents: number };
}

interface Toast {
  id: number;
  message: string;
  type: string;
}

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<WorkflowTemplate[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, type = "info") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 4000);
  }, []);

  const fetchWorkflows = useCallback(async () => {
    try {
      const res = await fetch("/api/workflows");
      const data = await res.json();
      if (data.success) {
        setWorkflows(data.data);
      }
    } catch {
      addToast("Failed to load workflows", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchWorkflows();
    fetch("/api/roles")
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setRoles(data.data);
        }
      })
      .catch(() => {});
  }, [fetchWorkflows]);

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Delete workflow "${name}"?`)) {
      return;
    }

    try {
      const csrfToken = getCookie("csrf-token");
      const headers: Record<string, string> = {};
      if (csrfToken) headers["x-csrf-token"] = csrfToken;

      const res = await fetch(`/api/workflows/${id}`, {
        method: "DELETE",
        headers,
      });
      const data = await res.json();
      if (data.success) {
        addToast("Workflow deleted", "success");
        fetchWorkflows();
      } else {
        addToast(data.error || "Delete failed", "error");
      }
    } catch {
      addToast("Delete failed", "error");
    }
  }

  return (
    <>
      <section className="glass-panel rounded-[2rem] p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.34em] text-cyan-300/70">Workflows</div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">Approval blueprints</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
              Compose role-based approval pipelines with a cleaner, more modular layout.
            </p>
          </div>
          <button
            className="rounded-2xl border border-cyan-300/30 bg-cyan-400/15 px-5 py-3 text-sm font-medium text-cyan-50 transition hover:bg-cyan-300/20"
            onClick={() => setShowCreateModal(true)}
          >
            + New Workflow
          </button>
        </div>
      </section>

      <section className="glass-panel mt-6 rounded-[2rem] p-4 sm:p-5">
        {loading ? (
          <EmptyCard title="Loading workflows" description="Pulling current approval templates..." />
        ) : workflows.length === 0 ? (
          <EmptyCard
            title="No workflows yet"
            description="Create your first approval pipeline template."
            action={
              <button
                className="rounded-2xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-3 text-sm text-cyan-50 transition hover:bg-cyan-300/20"
                onClick={() => setShowCreateModal(true)}
              >
                Create workflow
              </button>
            }
          />
        ) : (
          <div className="grid gap-4">
            {workflows.map((workflow) => {
              const expanded = expandedId === workflow.id;
              return (
                <div key={workflow.id} className="rounded-[1.75rem] border border-white/10 bg-slate-950/60 p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <button className="text-left" onClick={() => setExpandedId(expanded ? null : workflow.id)}>
                      <div className="text-xl font-medium text-white">{workflow.name}</div>
                      {workflow.description ? (
                        <div className="mt-2 max-w-2xl text-sm text-slate-400">{workflow.description}</div>
                      ) : null}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className="rounded-full border border-sky-400/20 bg-sky-400/10 px-3 py-1 text-xs text-sky-200">
                          {workflow.documentType || "Unmapped type"}
                        </span>
                        <span className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">
                          {workflow.stages.length} stage{workflow.stages.length !== 1 ? "s" : ""}
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">
                          {workflow._count.documents} linked document{workflow._count.documents !== 1 ? "s" : ""}
                        </span>
                      </div>
                    </button>

                    <div className="flex gap-2">
                      <button
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 transition hover:border-cyan-300/30"
                        onClick={() => setExpandedId(expanded ? null : workflow.id)}
                      >
                        {expanded ? "Collapse" : "Expand"}
                      </button>
                      <button
                        className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 transition hover:bg-rose-500/20"
                        onClick={() => handleDelete(workflow.id, workflow.name)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {expanded ? (
                    <div className="mt-5 grid gap-3 border-t border-white/10 pt-5 md:grid-cols-2 xl:grid-cols-4">
                      {workflow.stages.map((stage) => (
                        <div key={stage.id} className="rounded-[1.25rem] border border-white/10 bg-white/[0.03] p-4">
                          <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-500">
                            Stage {stage.stageOrder}
                          </div>
                          <div className="mt-3 text-sm font-medium text-white">{stage.requiredRole.name}</div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {showCreateModal ? (
        <CreateWorkflowModal
          roles={roles}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            addToast("Workflow created!", "success");
            fetchWorkflows();
          }}
          onError={(message) => addToast(message, "error")}
        />
      ) : null}

      <ToastStack toasts={toasts} />
    </>
  );
}

function CreateWorkflowModal({
  roles,
  onClose,
  onSuccess,
  onError,
}: {
  roles: Role[];
  onClose: () => void;
  onSuccess: () => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [documentType, setDocumentType] = useState<(typeof DOCUMENT_TYPES)[number]>(DOCUMENT_TYPES[0]);
  const [stages, setStages] = useState([{ stageOrder: 1, requiredRoleId: "" }]);
  const [submitting, setSubmitting] = useState(false);

  function addStage() {
    setStages((prev) => [...prev, { stageOrder: prev.length + 1, requiredRoleId: "" }]);
  }

  function removeStage(index: number) {
    setStages((prev) => prev.filter((_, i) => i !== index).map((stage, i) => ({ ...stage, stageOrder: i + 1 })));
  }

  function updateStageRole(index: number, roleId: string) {
    setStages((prev) => prev.map((stage, i) => (i === index ? { ...stage, requiredRoleId: roleId } : stage)));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (stages.some((stage) => !stage.requiredRoleId)) {
      onError("All stages must have a role assigned");
      return;
    }

    setSubmitting(true);
    try {
      const csrfToken = getCookie("csrf-token");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (csrfToken) headers["x-csrf-token"] = csrfToken;

      const res = await fetch("/api/workflows", {
        method: "POST",
        headers,
        body: JSON.stringify({ name, description: description || undefined, documentType, stages }),
      });
      const data = await res.json();
      if (data.success) {
        onSuccess();
      } else {
        onError(data.error || "Failed to create workflow");
      }
    } catch {
      onError("Failed to create workflow");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalShell title="Create workflow" onClose={onClose}>
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div>
          <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Workflow name</label>
          <input
            className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40"
            type="text"
            placeholder="Compliance Approval"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div>
          <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Description</label>
          <input
            className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40"
            type="text"
            placeholder="Three-stage review for sensitive documents"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Document type</label>
          <select
            className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition focus:border-cyan-300/40"
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value as (typeof DOCUMENT_TYPES)[number])}
            required
          >
            {DOCUMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs leading-5 text-slate-500">This workflow will be auto-assigned whenever someone uploads that document type.</p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Stages</div>
            <button
              type="button"
              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 transition hover:border-cyan-300/30"
              onClick={addStage}
            >
              Add stage
            </button>
          </div>

          {stages.map((stage, index) => (
            <div key={stage.stageOrder} className="rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-sm font-medium text-white">Stage {stage.stageOrder}</div>
                {stages.length > 1 ? (
                  <button
                    type="button"
                    className="text-xs text-rose-200 transition hover:text-rose-100"
                    onClick={() => removeStage(index)}
                  >
                    Remove
                  </button>
                ) : null}
              </div>
              <select
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition focus:border-cyan-300/40"
                value={stage.requiredRoleId}
                onChange={(e) => updateStageRole(index, e.target.value)}
                required
              >
                <option value="">Choose a role</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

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
            disabled={submitting}
          >
            {submitting ? "Creating..." : "Create workflow"}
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
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-cyan-300/70">Workflow modal</div>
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

function EmptyCard({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-white/10 bg-slate-950/40 px-6 py-10 text-center">
      <div className="h-14 w-14 rounded-2xl border border-cyan-300/20 bg-cyan-400/10" />
      <h3 className="mt-5 text-xl font-medium text-white">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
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

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? match[2] : undefined;
}
