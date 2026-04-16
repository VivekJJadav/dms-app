"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

const PASSWORD_HINT =
  "Use 8+ characters with uppercase, lowercase, a number, and a special character.";

interface UserProfile {
  id: string;
  email: string;
  oauthProvider: string | null;
  createdAt: string;
  role: { id: string; name: string; description: string | null };
  permissions: string[];
}

interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
}

interface Toast {
  id: number;
  message: string;
  type: string;
}

export default function SettingsPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [changingPw, setChangingPw] = useState(false);

  const addToast = useCallback((message: string, type = "info") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 4000);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/api/user/me").then((r) => r.json()),
      fetch("/api/user/activity?limit=15").then((r) => r.json()),
    ])
      .then(([profileData, activityData]) => {
        if (profileData.success) {
          setProfile(profileData.data);
        }
        if (activityData.success) {
          setActivity(activityData.data);
        }
      })
      .catch(() => addToast("Failed to load settings", "error"))
      .finally(() => setLoading(false));
  }, [addToast]);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPw !== confirmPw) {
      addToast("Passwords do not match", "error");
      return;
    }

    setChangingPw(true);
    try {
      const csrfToken = getCookie("csrf-token");
      const res = await fetch("/api/user/me", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { "x-csrf-token": csrfToken } : {}),
        },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      const data = await res.json();
      if (data.success) {
        addToast("Password changed successfully", "success");
        setCurrentPw("");
        setNewPw("");
        setConfirmPw("");
      } else {
        const newPasswordError = data.errors?.newPassword?.[0];
        const currentPasswordError = data.errors?.currentPassword?.[0];
        addToast(newPasswordError || currentPasswordError || data.error || "Failed to change password", "error");
      }
    } catch {
      addToast("Failed to change password", "error");
    } finally {
      setChangingPw(false);
    }
  }

  if (loading) {
    return (
      <div className="glass-panel rounded-[2rem] p-6">
        <div className="flex min-h-[320px] items-center justify-center text-slate-400">Loading settings...</div>
      </div>
    );
  }

  return (
    <>
      <section className="glass-panel rounded-[2rem] p-5 sm:p-6">
        <div className="font-mono text-[11px] uppercase tracking-[0.34em] text-cyan-300/70">Settings</div>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">Identity and access</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
          Review your account profile, permissions, and security controls in a simpler operational view.
        </p>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="glass-panel rounded-[2rem] p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-[1.75rem] border border-cyan-300/20 bg-cyan-400/10 text-3xl font-semibold text-cyan-100">
              {profile?.email?.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="text-2xl font-semibold text-white">{profile?.email}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-200">
                  {profile?.role.name}
                </span>
                {profile?.oauthProvider ? (
                  <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-xs text-amber-200">
                    OAuth: {profile.oauthProvider}
                  </span>
                ) : null}
              </div>
              <div className="mt-3 text-sm text-slate-400">
                Member since {profile?.createdAt ? formatDate(profile.createdAt) : "-"}
              </div>
            </div>
          </div>

          <div className="mt-8">
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">
              Permissions ({profile?.permissions.length ?? 0})
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {profile?.permissions.map((permission) => (
                <span key={permission} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">
                  {permission}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="glass-panel rounded-[2rem] p-5 sm:p-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Password</div>
          <h3 className="mt-3 text-xl font-medium text-white">Update credentials</h3>
          {profile?.oauthProvider ? (
            <p className="mt-4 text-sm leading-6 text-slate-400">Password changes are not available for OAuth accounts.</p>
          ) : (
            <form className="mt-5 space-y-4" onSubmit={handleChangePassword}>
              <input
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40"
                type="password"
                placeholder="Current password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                required
              />
              <div>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40"
                  type="password"
                  placeholder="New password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  required
                  minLength={8}
                />
                <p className="mt-2 text-xs leading-5 text-slate-500">{PASSWORD_HINT}</p>
              </div>
              <input
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40"
                type="password"
                placeholder="Confirm new password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                required
              />
              <button
                type="submit"
                className="rounded-xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-2.5 text-sm text-cyan-50 transition hover:bg-cyan-300/20 disabled:opacity-50"
                disabled={changingPw}
              >
                {changingPw ? "Updating..." : "Update password"}
              </button>
            </form>
          )}
        </section>

        <section className="glass-panel rounded-[2rem] p-5 sm:p-6 xl:col-span-2">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">Recent activity</div>
          <div className="mt-5 grid gap-3">
            {activity.length === 0 ? (
              <div className="rounded-[1.5rem] border border-dashed border-white/10 bg-slate-950/40 px-6 py-10 text-center text-slate-400">
                No activity yet.
              </div>
            ) : (
              activity.map((entry) => (
                <div key={entry.id} className="flex flex-col gap-3 rounded-[1.5rem] border border-white/10 bg-slate-950/60 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm font-medium text-white">{formatAction(entry.action)}</div>
                    <div className="mt-2 inline-flex rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">
                      {entry.entityType}
                    </div>
                  </div>
                  <div className="text-sm text-slate-500">{formatDate(entry.createdAt)}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <ToastStack toasts={toasts} />
    </>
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
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAction(action: string) {
  return action
    .replace(/\./g, " ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? match[2] : undefined;
}
