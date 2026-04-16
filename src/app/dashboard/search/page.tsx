"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface SearchResult {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  owner: { id: string; email: string };
  currentBranch: { id: string; name: string } | null;
}

interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const STATUSES = ["Draft", "Pending", "Approved", "Rejected", "Archived"];

export default function SearchPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  const search = useCallback(async (q: string, selectedStatus: string | null, page = 1) => {
    if (!q.trim()) {
      setResults([]);
      setPagination(null);
      setSearched(false);
      return;
    }

    setLoading(true);
    setSearched(true);
    try {
      const params = new URLSearchParams({ query: q, page: String(page) });
      if (selectedStatus) {
        params.set("status", selectedStatus);
      }
      const res = await fetch(`/api/search?${params}`);
      const data = await res.json();
      if (data.success) {
        setResults(data.data.documents);
        setPagination(data.data.pagination);
      }
    } catch {
      // Intentionally silent for now.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      search(query, status);
    }, 300);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, search, status]);

  return (
    <div className="space-y-6">
      <section className="glass-panel rounded-[2rem] p-5 sm:p-6">
        <div className="font-mono text-[11px] uppercase tracking-[0.34em] text-cyan-300/70">Search</div>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">Signal scan</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
          Search document titles and indexed content with a cleaner filtering surface.
        </p>

        <div className="mt-6 space-y-4">
          <div className="relative">
            <svg
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              className="w-full rounded-[1.5rem] border border-white/10 bg-slate-950/70 py-4 pl-12 pr-4 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-300/40"
              type="text"
              placeholder="Search by title or content..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <FilterChip active={!status} label="All" onClick={() => setStatus(null)} />
            {STATUSES.map((item) => (
              <FilterChip
                key={item}
                active={status === item}
                label={item}
                onClick={() => setStatus(status === item ? null : item)}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="glass-panel rounded-[2rem] p-4 sm:p-5">
        {loading ? (
          <SearchEmpty title="Searching" description="Sweeping indexed document data..." />
        ) : !searched ? (
          <SearchEmpty title="Start typing to search" description="Your results will appear here as soon as the query is active." />
        ) : results.length === 0 ? (
          <SearchEmpty title="No results found" description="Try a broader keyword or remove the current status filter." />
        ) : (
          <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-slate-950/60">
            <div className="border-b border-white/10 px-5 py-4 text-sm text-slate-400">
              {pagination?.total} result{pagination?.total !== 1 ? "s" : ""} found
            </div>

            <div className="divide-y divide-white/10">
              {results.map((doc) => (
                <button
                  key={doc.id}
                  className="grid w-full gap-3 px-5 py-5 text-left transition hover:bg-white/[0.03] lg:grid-cols-[1.4fr_0.8fr_0.8fr_1fr_0.8fr]"
                  onClick={() => router.push(`/dashboard/documents/${doc.id}`)}
                >
                  <div>
                    <div className="text-base font-medium text-white">{doc.title}</div>
                    <div className="mt-1 text-xs text-slate-500 lg:hidden">{doc.owner.email}</div>
                  </div>
                  <div>
                    <StatusBadge status={doc.status} />
                  </div>
                  <div className="text-sm text-slate-300">{doc.currentBranch?.name || "Primary"}</div>
                  <div className="truncate text-sm text-slate-400">{doc.owner.email}</div>
                  <div className="text-sm text-slate-500">{formatDate(doc.updatedAt)}</div>
                </button>
              ))}
            </div>

            {pagination && pagination.totalPages > 1 ? (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 px-5 py-4 sm:flex-row">
                <button
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-200 transition hover:border-cyan-300/30 disabled:opacity-40"
                  disabled={pagination.page <= 1}
                  onClick={() => search(query, status, pagination.page - 1)}
                >
                  Previous
                </button>
                <div className="font-mono text-xs uppercase tracking-[0.24em] text-slate-500">
                  Page {pagination.page} of {pagination.totalPages}
                </div>
                <button
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-200 transition hover:border-cyan-300/30 disabled:opacity-40"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => search(query, status, pagination.page + 1)}
                >
                  Next
                </button>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

function FilterChip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      className={[
        "rounded-full border px-4 py-2 text-xs font-medium uppercase tracking-[0.18em] transition",
        active
          ? "border-cyan-300/30 bg-cyan-400/15 text-cyan-100"
          : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-100",
      ].join(" ")}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function SearchEmpty({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-white/10 bg-slate-950/40 px-6 py-10 text-center">
      <div className="h-14 w-14 rounded-2xl border border-cyan-300/20 bg-cyan-400/10" />
      <h3 className="mt-5 text-xl font-medium text-white">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">{description}</p>
    </div>
  );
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

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
