"use client";

/**
 * Admin people tables (students / teachers / parents): search, class filter,
 * account-status pills, invitation links and a safer two-step delete.
 * Audit BUG-06 and TASK-P1-4.
 */
import { useMemo, useState } from "react";
import { paginate } from "@/shared/lib/paginate";
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Link2,
  Loader2,
  Pencil,
  Search,
  Trash2,
  UserCheck,
} from "lucide-react";

export type AccountStatus = "active" | "invited" | "suspended";
export type StatusFilter = "all" | AccountStatus;

/**
 * A provisioned account that has never signed in is still "Invited".
 * Suspension (set by the school admin) wins over both.
 */
export function accountStatus(
  lastLoginAt: Date | string | null | undefined,
  suspended?: boolean,
): AccountStatus {
  if (suspended) return "suspended";
  return lastLoginAt ? "active" : "invited";
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/\s+/g, " ").trim();
}

/** Case-insensitive "every word appears somewhere" match. */
export function matchesQuery(query: string, ...fields: (string | null | undefined)[]) {
  const q = normalize(query);
  if (!q) return true;
  const haystack = normalize(fields.filter(Boolean).join(" "));
  return q.split(" ").every((word) => haystack.includes(word));
}

export function usePeopleFilters<T>(
  rows: T[],
  pick: (row: T) => {
    text: (string | null | undefined)[];
    classIds?: string[];
    lastLoginAt?: Date | string | null;
    suspended?: boolean;
  },
) {
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const counts = useMemo(() => {
    const counts = { all: rows.length, active: 0, invited: 0, suspended: 0 };
    for (const row of rows) {
      const meta = pick(row);
      counts[accountStatus(meta.lastLoginAt, meta.suspended)] += 1;
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        const meta = pick(row);
        if (!matchesQuery(query, ...meta.text)) return false;
        if (classFilter !== "all") {
          const ids = meta.classIds ?? [];
          if (classFilter === "unassigned" ? ids.length > 0 : !ids.includes(classFilter)) {
            return false;
          }
        }
        if (status !== "all" && accountStatus(meta.lastLoginAt, meta.suspended) !== status) {
          return false;
        }
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, query, classFilter, status],
  );

  const paged = useMemo(() => paginate(filtered, page), [filtered, page]);

  // Any change to search or filters jumps back to the first page.
  return {
    query,
    setQuery: (value: string) => {
      setQuery(value);
      setPage(1);
    },
    classFilter,
    setClassFilter: (value: string) => {
      setClassFilter(value);
      setPage(1);
    },
    status,
    setStatus: (value: StatusFilter) => {
      setStatus(value);
      setPage(1);
    },
    counts,
    filtered,
    pageRows: paged.rows,
    pagination: {
      page: paged.page,
      pageCount: paged.pageCount,
      start: paged.start,
      end: paged.end,
      total: filtered.length,
      setPage,
    },
    isFiltering: query.trim() !== "" || classFilter !== "all" || status !== "all",
    clear: () => {
      setQuery("");
      setClassFilter("all");
      setStatus("all");
      setPage(1);
    },
  };
}

const PILL_BASE =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition";

export function PeopleFilterBar({
  label,
  query,
  onQuery,
  classes,
  classFilter,
  onClassFilter,
  status,
  onStatus,
  counts,
  shown,
  onClear,
  isFiltering,
}: {
  label: string;
  query: string;
  onQuery: (value: string) => void;
  classes?: { id: string; name: string; section: string }[];
  classFilter?: string;
  onClassFilter?: (value: string) => void;
  status: StatusFilter;
  onStatus: (value: StatusFilter) => void;
  counts: { all: number; active: number; invited: number; suspended?: number };
  shown: number;
  onClear: () => void;
  isFiltering: boolean;
}) {
  const pills: { id: StatusFilter; text: string; count: number }[] = [
    { id: "all", text: "All", count: counts.all },
    { id: "active", text: "Active", count: counts.active },
    { id: "invited", text: "Invited", count: counts.invited },
    { id: "suspended", text: "Suspended", count: counts.suspended ?? 0 },
  ];
  return (
    <div className="space-y-3 rounded-xl border border-[#E5E5E5] bg-white p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search {label}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder={`Search ${label} by name, email or phone`}
            className="h-11 w-full rounded-xl border border-[#E5E5E5] bg-white pl-9 pr-3 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[var(--sp-brand)] focus:outline-none"
          />
        </label>
        {classes && onClassFilter ? (
          <label className="sm:w-56">
            <span className="sr-only">Filter by class</span>
            <select
              value={classFilter ?? "all"}
              onChange={(e) => onClassFilter(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#E5E5E5] bg-white px-3 text-sm text-[#111827] focus:border-[var(--sp-brand)] focus:outline-none"
            >
              <option value="all">All classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {`${c.name} ${c.section}`.trim()}
                </option>
              ))}
              <option value="unassigned">Unassigned</option>
            </select>
          </label>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
        {pills.map((pill) => {
          const active = status === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              aria-pressed={active}
              onClick={() => onStatus(pill.id)}
              className={`${PILL_BASE} ${
                active
                  ? "border-[#111827] bg-[#111827] text-white"
                  : "border-[#E5E5E5] bg-white text-[#374151] hover:bg-[#F8F8F6]"
              }`}
            >
              {pill.text}
              <span className={active ? "text-white/70" : "text-[#9CA3AF]"}>{pill.count}</span>
            </button>
          );
        })}
        <span className="ml-auto text-xs text-[#6B7280]">
          Showing {shown} of {counts.all}
          {isFiltering ? (
            <button
              type="button"
              onClick={onClear}
              className="ml-2 font-semibold text-[var(--sp-brand-text)] hover:underline"
            >
              Clear filters
            </button>
          ) : null}
        </span>
      </div>
    </div>
  );
}

export function AccountStatusPill({
  lastLoginAt,
  suspended,
}: {
  lastLoginAt?: Date | string | null;
  suspended?: boolean;
}) {
  const status = accountStatus(lastLoginAt, suspended);
  if (status === "suspended") {
    return (
      <span
        className="inline-flex items-center rounded-full bg-[#FDF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#C1121F]"
        title="Cannot sign in until reactivated"
      >
        Suspended
      </span>
    );
  }
  return status === "active" ? (
    <span className="inline-flex items-center rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[11px] font-semibold text-[#15803D]">
      Active
    </span>
  ) : (
    <span
      className="inline-flex items-center rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-semibold text-[#52525B]"
      title="Has not signed in yet"
    >
      Invited
    </span>
  );
}

export function FilteredEmptyRow({ colSpan, onClear }: { colSpan: number; onClear: () => void }) {
  return (
    <tr className="border-t border-[#E5E7EB]">
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-[#6B7280]">
        No one matches these filters.{" "}
        <button
          type="button"
          onClick={onClear}
          className="font-semibold text-[var(--sp-brand-text)] hover:underline"
        >
          Clear filters
        </button>
      </td>
    </tr>
  );
}

/**
 * Row actions with a visual safety gap before Delete and an inline two-step
 * confirmation ("Delete" → "Confirm delete"). Optional invitation link copy.
 */
export function SafeRowActions({
  onEdit,
  onDelete,
  busy,
  name,
  invite,
}: {
  onEdit: () => void;
  onDelete: () => void;
  busy?: boolean;
  name?: string;
  invite?: {
    tenant: string;
    userId: string;
    lastLoginAt?: Date | string | null;
    suspended?: boolean;
    /** Called after suspend / reactivate succeeds. Enables the access menu. */
    onSuspendedChange?: (suspended: boolean) => void;
    onReset?: () => void;
  };
}) {
  const [confirming, setConfirming] = useState(false);
  const status = invite ? accountStatus(invite.lastLoginAt, invite.suspended) : null;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {invite && status === "invited" ? (
        <InviteLinkButton tenant={invite.tenant} userId={invite.userId} name={name} />
      ) : null}
      {invite && invite.onSuspendedChange ? (
        <AccountAccessActions
          tenant={invite.tenant}
          userId={invite.userId}
          name={name}
          suspended={Boolean(invite.suspended)}
          canReset={status === "active"}
          onSuspendedChange={invite.onSuspendedChange}
          onReset={invite.onReset}
        />
      ) : null}
      <button
        type="button"
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60"
        onClick={onEdit}
        disabled={busy}
      >
        <Pencil className="h-3.5 w-3.5" />
        Edit
      </button>
      <span className="mx-1 hidden h-6 w-px bg-[#E5E7EB] sm:block" aria-hidden />
      {confirming ? (
        <span className="inline-flex items-center gap-1.5" role="group" aria-label="Confirm delete">
          <button
            type="button"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60"
            onClick={() => {
              setConfirming(false);
              onDelete();
            }}
            disabled={busy}
            aria-label={name ? `Confirm delete ${name}` : "Confirm delete"}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Confirm delete
          </button>
          <button
            type="button"
            className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-semibold text-[#6B7280] hover:bg-[#F3F4F6]"
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-60"
          onClick={() => setConfirming(true)}
          disabled={busy}
          aria-label={name ? `Delete ${name}` : "Delete"}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </button>
      )}
    </div>
  );
}

export function InviteLinkButton({
  tenant,
  userId,
  name,
}: {
  tenant: string;
  userId: string;
  name?: string;
}) {
  const [state, setState] = useState<"idle" | "busy" | "copied" | "error">("idle");
  const [link, setLink] = useState("");

  async function createLink() {
    setState("busy");
    try {
      const res = await fetch(`/api/tenants/${tenant}/seniors/admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create-invite", userId }),
      });
      const json = (await res.json()) as { error?: string; invite?: { url: string } };
      if (!res.ok || !json.invite?.url) throw new Error(json.error || "Failed");
      setLink(json.invite.url);
      try {
        await navigator.clipboard.writeText(json.invite.url);
        setState("copied");
      } catch {
        setState("idle");
      }
    } catch {
      setState("error");
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void createLink()}
        disabled={state === "busy"}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60"
        title={`Create a 7-day activation link${name ? ` for ${name}` : ""}`}
      >
        {state === "busy" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : state === "copied" ? (
          <Check className="h-3.5 w-3.5 text-[#15803D]" />
        ) : (
          <Link2 className="h-3.5 w-3.5" />
        )}
        {state === "copied" ? "Link copied" : state === "error" ? "Try again" : "Invite link"}
      </button>
      {link && state !== "copied" ? (
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="w-56 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] text-[#374151]"
          aria-label="Activation link"
        />
      ) : null}
    </span>
  );
}

/**
 * Suspend / reactivate and one-click credential reset. Reset makes the old
 * password stop working and returns a fresh single-use activation link that
 * the admin shares; no password is ever generated or displayed.
 */
export function AccountAccessActions({
  tenant,
  userId,
  name,
  suspended,
  canReset,
  onSuspendedChange,
  onReset,
}: {
  tenant: string;
  userId: string;
  name?: string;
  suspended: boolean;
  canReset: boolean;
  onSuspendedChange: (suspended: boolean) => void;
  onReset?: () => void;
}) {
  const [busy, setBusy] = useState<"" | "suspend" | "reset">("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const btn =
    "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60";

  async function post(action: string) {
    const res = await fetch(`/api/tenants/${tenant}/seniors/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, userId }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      invite?: { url: string };
    };
    if (!res.ok) throw new Error(json.error || "Failed");
    return json;
  }

  async function toggleSuspend() {
    setBusy("suspend");
    setError("");
    try {
      await post(suspended ? "reactivate-user" : "suspend-user");
      setLink("");
      setCopied(false);
      onSuspendedChange(!suspended);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy("");
    }
  }

  async function reset() {
    setBusy("reset");
    setError("");
    setConfirmReset(false);
    try {
      const json = await post("reset-credentials");
      const url = json.invite?.url;
      if (!url) throw new Error("No activation link was returned");
      setLink(url);
      onReset?.();
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy("");
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex flex-wrap items-center justify-end gap-2">
        {canReset && !suspended ? (
          confirmReset ? (
            <span className="inline-flex items-center gap-1.5" role="group" aria-label="Confirm reset">
              <button type="button" className={btn} onClick={() => void reset()} disabled={busy !== ""}>
                Confirm reset
              </button>
              <button
                type="button"
                className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-semibold text-[#6B7280] hover:bg-[#F3F4F6]"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              className={btn}
              onClick={() => setConfirmReset(true)}
              disabled={busy !== ""}
              title={`Old password stops working; you get a new 7-day sign-in link${name ? ` for ${name}` : ""}`}
            >
              {busy === "reset" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : copied ? (
                <Check className="h-3.5 w-3.5 text-[#15803D]" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              {copied ? "Reset link copied" : "Reset access"}
            </button>
          )
        ) : null}
        <button
          type="button"
          className={btn}
          onClick={() => void toggleSuspend()}
          disabled={busy !== ""}
          aria-label={`${suspended ? "Reactivate" : "Suspend"}${name ? ` ${name}` : ""}`}
        >
          {busy === "suspend" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : suspended ? (
            <UserCheck className="h-3.5 w-3.5" />
          ) : (
            <Ban className="h-3.5 w-3.5" />
          )}
          {suspended ? "Reactivate" : "Suspend"}
        </button>
      </span>
      {copied ? <span role="status" className="text-[11px] text-[#15803D]">Reset link copied</span> : null}
      {link && !copied ? (
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="w-56 rounded-md border border-[#E5E7EB] px-2 py-1 text-[11px] text-[#374151]"
          aria-label="New sign-in link"
        />
      ) : null}
      {error ? <span className="text-[11px] text-[#B91C1C]">{error}</span> : null}
    </span>
  );
}

/** Page controls under an admin people table. Hidden when everything fits on one page. */
export function PeoplePagination({
  label,
  page,
  pageCount,
  start,
  end,
  total,
  setPage,
}: {
  label: string;
  page: number;
  pageCount: number;
  start: number;
  end: number;
  total: number;
  setPage: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  const btn =
    "inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F3F4F6] px-4 py-3 text-xs text-[#6B7280]"
      aria-label={`${label} pages`}
    >
      <span>
        Showing {start + 1}–{end} of {total} {label}
      </span>
      <span className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => setPage(page - 1)} disabled={page <= 1}>
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </button>
        <span aria-live="polite">
          Page {page} of {pageCount}
        </span>
        <button
          type="button"
          className={btn}
          onClick={() => setPage(page + 1)}
          disabled={page >= pageCount}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </span>
    </nav>
  );
}

export type CreatedInvite = { name: string; email: string; url: string };

/** Collect activation links from a create-user / bulk-create response. */
export function invitesFromResponse(
  json: unknown,
  people: { fullName: string; email: string }[],
): CreatedInvite[] {
  const data = (json ?? {}) as {
    invite?: { url?: string; fullName?: string; email?: string } | null;
    results?: { ok?: boolean; email?: string; inviteUrl?: string }[];
  };
  const nameFor = (email: string) =>
    people.find((p) => p.email.trim().toLowerCase() === email.trim().toLowerCase())?.fullName ||
    email;
  if (data.invite?.url) {
    const email = data.invite.email || people[0]?.email || "";
    return [{ name: data.invite.fullName || nameFor(email), email, url: data.invite.url }];
  }
  return (data.results ?? [])
    .filter((r) => r.ok && r.inviteUrl && r.email)
    .map((r) => ({ name: nameFor(r.email!), email: r.email!, url: r.inviteUrl! }));
}

function csvCell(value: string) {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Shown after accounts are created without a password: every account gets a
 * single-use, 7-day activation link the admin shares privately.
 */
export function CreatedInvitesNotice({
  invites,
  onClose,
}: {
  invites: CreatedInvite[];
  onClose: () => void;
}) {
  const [copied, setCopied] = useState("");
  if (invites.length === 0) return null;

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setCopied("");
    }
  }

  function download() {
    const csv = [
      "name,email,activationLink",
      ...invites.map((i) => [i.name, i.email, i.url].map(csvCell).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "activation-links.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div
      role="status"
      className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-sm text-[#14532D]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {invites.length === 1
              ? "Account created. Share this activation link."
              : `${invites.length} accounts created. Share each activation link.`}
          </p>
          <p className="mt-0.5 text-xs text-[#166534]">
            Links are single-use and expire in 7 days. The person sets their own password.
          </p>
        </div>
        <div className="flex gap-2">
          {invites.length > 1 ? (
            <button
              type="button"
              onClick={download}
              className="inline-flex min-h-[32px] items-center rounded-lg border border-[#BBF7D0] bg-white px-3 text-xs font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
            >
              Download CSV
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[32px] items-center rounded-lg px-2 text-xs font-semibold text-[#166534] hover:underline"
          >
            Dismiss
          </button>
        </div>
      </div>
      <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
        {invites.map((invite) => (
          <li key={invite.url} className="flex flex-wrap items-center gap-2">
            <span className="min-w-[10rem] font-medium">{invite.name}</span>
            <input
              readOnly
              value={invite.url}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={`Activation link for ${invite.name}`}
              className="min-w-0 flex-1 rounded-md border border-[#BBF7D0] bg-white px-2 py-1 text-[11px] text-[#374151]"
            />
            <button
              type="button"
              onClick={() => void copy(invite.url, invite.url)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-xs font-semibold text-[#14532D]"
            >
              {copied === invite.url ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
              {copied === invite.url ? "Copied" : "Copy"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
