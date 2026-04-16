"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!data.success) {
        setError(data.error || "Login failed");
        return;
      }

      router.push("/dashboard");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-24 h-72 w-72 -translate-x-[130%] rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="absolute right-10 top-16 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="absolute bottom-0 left-1/2 h-64 w-[42rem] -translate-x-1/2 rounded-full bg-sky-300/10 blur-3xl" />
      </div>

      <div className="relative grid w-full max-w-6xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="glass-panel scan-line data-grid hidden rounded-[2rem] p-8 lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.38em] text-cyan-300/70">
              DMS Orbit
            </div>
            <h1 className="mt-6 max-w-xl text-5xl font-semibold leading-tight tracking-tight text-white">
              Minimal command surfaces for complex document operations.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-300">
              A cleaner control room for approvals, branching, version history, and secure collaboration.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ["Realtime", "Version intelligence"],
              ["Approvals", "Role-aware pipelines"],
              ["Security", "RBAC-first access"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-[1.5rem] border border-white/10 bg-slate-950/60 p-4">
                <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-slate-500">{label}</div>
                <div className="mt-3 text-sm text-slate-100">{value}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
          <div className="mb-8">
            <div className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan-300/70">
              Sign in
            </div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">Access the workspace</h2>
            <p className="mt-2 text-sm text-slate-400">Enter your credentials to continue into the new dashboard.</p>
          </div>

          {error ? (
            <div className="mb-5 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          ) : null}

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40 focus:bg-slate-950"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40 focus:bg-slate-950"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center rounded-2xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-3.5 text-sm font-medium text-cyan-50 transition hover:border-cyan-200/40 hover:bg-cyan-300/20 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={loading}
            >
              {loading ? "Authenticating..." : "Enter Orbit"}
            </button>
          </form>

          <div className="mt-6 text-sm text-slate-400">
            No account yet?{" "}
            <Link className="text-cyan-300 transition hover:text-cyan-100" href="/register">
              Create one
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
