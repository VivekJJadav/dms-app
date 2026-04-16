"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

interface UserInfo {
  email: string;
  role: { name: string };
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserInfo | null>(null);
  const headerContent = getHeaderContent(pathname);

  useEffect(() => {
    fetch("/api/user/me")
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setUser(data.data);
        }
      })
      .catch(() => {});
  }, []);

  async function handleLogout() {
    const csrfToken = getCookie("csrf-token");
    const headers: Record<string, string> = {};
    if (csrfToken) headers["x-csrf-token"] = csrfToken;

    await fetch("/api/auth/logout", {
      method: "POST",
      headers,
    });
    router.push("/login");
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-0 top-0 h-80 w-80 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="absolute right-0 top-20 h-96 w-96 rounded-full bg-indigo-500/15 blur-3xl" />
      </div>

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1680px] gap-6 px-4 py-4 lg:px-6">
        <aside className="glass-panel hidden w-80 shrink-0 rounded-[2rem] border-white/10 p-5 lg:flex lg:flex-col">
          <button
            className="rounded-[1.75rem] border border-cyan-400/20 bg-slate-950/70 px-5 py-5 text-left transition hover:border-cyan-300/40 hover:bg-slate-900/80"
            onClick={() => router.push("/dashboard")}
          >
            <div className="font-mono text-[11px] uppercase tracking-[0.35em] text-cyan-300/70">
              FlowState DMS
            </div>
            <div className="mt-3 text-2xl font-semibold tracking-tight text-white">
              Clear document work, without the clutter
            </div>
            <div className="mt-2 text-sm text-slate-400">
              Manage files, approvals, and workflows from one calm, structured workspace.
            </div>
          </button>

          <nav className="mt-6 flex flex-1 flex-col gap-2">
            {navItems.map((item) => {
              const active = item.path === "/dashboard" ? pathname === item.path : pathname.startsWith(item.path);
              return (
                <button
                  key={item.path}
                  onClick={() => router.push(item.path)}
                  className={[
                    "group flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition",
                    active
                      ? "border-cyan-300/40 bg-cyan-400/10 text-white shadow-[0_0_30px_rgba(34,211,238,0.12)]"
                      : "border-transparent bg-white/[0.02] text-slate-400 hover:border-white/10 hover:bg-white/[0.05] hover:text-slate-100",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "flex h-10 w-10 items-center justify-center rounded-2xl border transition",
                      active
                        ? "border-cyan-300/30 bg-cyan-400/10 text-cyan-200"
                        : "border-white/10 bg-slate-950/60 text-slate-500 group-hover:text-cyan-200",
                    ].join(" ")}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5">
                      {item.icon}
                    </svg>
                  </span>
                  <span className="flex-1 text-left">{item.label}</span>
                  {active ? <span className="h-2 w-2 rounded-full bg-cyan-300 status-dot text-cyan-300" /> : null}
                </button>
              );
            })}
          </nav>

          <div className="rounded-[1.75rem] border border-white/10 bg-slate-950/60 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-400/10 text-lg font-semibold text-cyan-100">
                {user?.email?.charAt(0).toUpperCase() || "U"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-100">{user?.email || "Loading..."}</div>
                <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.28em] text-slate-500">
                  {user?.role?.name || "Syncing profile"}
                </div>
              </div>
            </div>
            <button
              className="mt-4 flex w-full items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300 transition hover:border-cyan-300/30 hover:bg-cyan-400/10 hover:text-white"
              onClick={handleLogout}
            >
              Sign Out
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <header className="glass-panel flex flex-col gap-4 rounded-[2rem] px-5 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.35em] text-cyan-300/70">
                FlowState DMS
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                {headerContent.title}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">{headerContent.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-full border border-cyan-300/20 bg-cyan-400/10 px-4 py-2 text-sm text-cyan-100">
                Secure document workflows
              </div>
              {user?.role?.name ? (
                <div className="rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-300">
                  {user.role.name}
                </div>
              ) : null}
            </div>
          </header>

          <main className="min-w-0">{children}</main>
        </div>
      </div>
    </div>
  );
}

const docIcon = (
  <>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
  </>
);

const searchIcon = (
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </>
);

const workflowIcon = (
  <>
    <path d="M6 6h4v4H6z" />
    <path d="M14 14h4v4h-4z" />
    <path d="M8 10v4h8" />
  </>
);

const approvalsIcon = (
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="m9.5 12.5 1.8 1.8 3.7-4.1" />
  </>
);

const settingsIcon = (
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 4.6 15a1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 9 4.6a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.6 1.6 0 0 0 19.4 9c.2.5.6.9 1.1 1H21a2 2 0 1 1 0 4h-.5c-.5.1-.9.5-1.1 1Z" />
  </>
);

const navItems = [
  { label: "Documents", path: "/dashboard", icon: docIcon },
  { label: "Search", path: "/dashboard/search", icon: searchIcon },
  { label: "Workflows", path: "/dashboard/workflows", icon: workflowIcon },
  { label: "Approvals", path: "/dashboard/approvals", icon: approvalsIcon },
  { label: "Settings", path: "/dashboard/settings", icon: settingsIcon },
];

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? match[2] : undefined;
}

function getHeaderContent(pathname: string) {
  if (pathname === "/dashboard") {
    return {
      title: "Documents",
      description: "See your latest files, track approval progress, and start new work without digging through extra interface noise.",
    };
  }

  if (pathname.startsWith("/dashboard/search")) {
    return {
      title: "Search",
      description: "Find the right document quickly with simple filters and a focused results view.",
    };
  }

  if (pathname.startsWith("/dashboard/workflows")) {
    return {
      title: "Workflows",
      description: "Set up approval paths that keep reviews moving and make responsibilities easy to follow.",
    };
  }

  if (pathname.startsWith("/dashboard/approvals")) {
    return {
      title: "Approvals",
      description: "Review pending decisions, see what needs attention, and keep document sign-off moving.",
    };
  }

  if (pathname.startsWith("/dashboard/settings")) {
    return {
      title: "Settings",
      description: "Adjust workspace behavior, permissions, and preferences in one place.",
    };
  }

  if (pathname.startsWith("/dashboard/documents/")) {
    return {
      title: "Document details",
      description: "Review versions, branch history, and approval activity for this document.",
    };
  }

  return {
    title: "Workspace",
    description: "Manage documents, workflows, and approvals in a simpler, more approachable interface.",
  };
}
