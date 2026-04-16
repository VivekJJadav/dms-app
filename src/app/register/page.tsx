"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const PASSWORD_HINT =
  "Use 8+ characters with uppercase, lowercase, a number, and a special character.";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [roles, setRoles] = useState<{ id: string; name: string }[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [rolesLoading, setRolesLoading] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/auth/register");
        const data = await res.json();

        if (data.success) {
          const loadedRoles = (data.data as { id: string; name: string }[]).sort((a, b) => {
            const priority = ["Employee", "Manager", "Admin"];
            const aIndex = priority.indexOf(a.name);
            const bIndex = priority.indexOf(b.name);
            return (aIndex === -1 ? priority.length : aIndex) - (bIndex === -1 ? priority.length : bIndex);
          });

          setRoles(loadedRoles);
          const employeeRole = loadedRoles.find((role) => role.name === "Employee") ?? loadedRoles[0];
          setSelectedRoleId(employeeRole?.id ?? "");
        } else {
          setError(data.error || "Failed to load roles");
        }
      } catch {
        setError("Failed to load roles");
      } finally {
        setRolesLoading(false);
      }
    })();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, roleId: selectedRoleId || undefined }),
      });

      const data = await res.json();

      if (!data.success) {
        const passwordError = data.errors?.password?.[0];
        const emailError = data.errors?.email?.[0];
        setError(passwordError || emailError || data.error || "Registration failed");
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
        <div className="absolute left-12 top-20 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="absolute right-1/4 top-12 h-96 w-96 rounded-full bg-indigo-500/15 blur-3xl" />
        <div className="absolute bottom-8 right-16 h-64 w-64 rounded-full bg-sky-400/10 blur-3xl" />
      </div>

      <div className="relative grid w-full max-w-6xl gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
          <div className="mb-8">
            <div className="font-mono text-[11px] uppercase tracking-[0.32em] text-cyan-300/70">
              Register
            </div>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">Create your access node</h1>
            <p className="mt-2 text-sm text-slate-400">Launch a secure account and enter the streamlined document grid.</p>
          </div>

          {error ? (
            <div className="mb-5 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          ) : null}

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500" htmlFor="reg-email">
                Email
              </label>
              <input
                id="reg-email"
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
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500" htmlFor="reg-password">
                Password
              </label>
              <input
                id="reg-password"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40 focus:bg-slate-950"
                type="password"
                placeholder="Min 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
              <p className="mt-2 text-xs leading-5 text-slate-500">{PASSWORD_HINT}</p>
            </div>

            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500" htmlFor="reg-role">
                Temporary role
              </label>
              <select
                id="reg-role"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-slate-100 outline-none transition focus:border-cyan-300/40 focus:bg-slate-950"
                value={selectedRoleId}
                onChange={(e) => setSelectedRoleId(e.target.value)}
                disabled={rolesLoading || loading}
                required
              >
                <option value="" disabled>
                  {rolesLoading ? "Loading roles..." : "Select a role"}
                </option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs leading-5 text-amber-300/80">
                Temporary demo setting: choose a signup role here until user management is added.
              </p>
            </div>

            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500" htmlFor="reg-confirm">
                Confirm password
              </label>
              <input
                id="reg-confirm"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40 focus:bg-slate-950"
                type="password"
                placeholder="Repeat your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center rounded-2xl border border-cyan-300/30 bg-cyan-400/15 px-4 py-3.5 text-sm font-medium text-cyan-50 transition hover:border-cyan-200/40 hover:bg-cyan-300/20 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={loading || rolesLoading || !selectedRoleId}
            >
              {loading ? "Provisioning..." : "Create account"}
            </button>
          </form>

          <div className="mt-6 text-sm text-slate-400">
            Already have an account?{" "}
            <Link className="text-cyan-300 transition hover:text-cyan-100" href="/login">
              Sign in
            </Link>
          </div>
        </section>

        <section className="glass-panel data-grid hidden rounded-[2rem] p-8 lg:block">
          <div className="font-mono text-[11px] uppercase tracking-[0.38em] text-cyan-300/70">Security profile</div>
          <div className="mt-8 space-y-5">
            {[
              ["Identity", "Credential validation enforced at registration"],
              ["Access", "Role-aware permissions applied across workflows"],
              ["Traceability", "Branching and version history preserved by design"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-[1.5rem] border border-white/10 bg-slate-950/60 p-5">
                <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-slate-500">{label}</div>
                <div className="mt-3 text-base text-slate-100">{value}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
