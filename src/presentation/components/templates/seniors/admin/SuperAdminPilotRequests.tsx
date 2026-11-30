"use client";

import { useMemo, useState } from "react";
import { Mail, Phone } from "lucide-react";
import type { PilotRequestRow } from "@/infrastructure/seniors/seniors-pilot-requests";
import {
  PILOT_REQUEST_STATUSES,
  PILOT_STATUS_LABEL,
  type PilotRequestStatus,
  isPilotRequestStatus,
} from "@/shared/lib/pilot-request";
import { cn } from "@/shared/lib/utils";
import { saRequest } from "./super-admin-api";
import { SA_BTN_SECONDARY, SA_INPUT, SaCard } from "./SuperAdminUi";

const STATUS_TONE: Record<PilotRequestStatus, string> = {
  new: "bg-blue-50 text-blue-700 border-blue-200",
  contacted: "bg-amber-50 text-amber-700 border-amber-200",
  scheduled: "bg-violet-50 text-violet-700 border-violet-200",
  converted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  declined: "bg-neutral-100 text-neutral-600 border-neutral-200",
};

function statusOf(value: string): PilotRequestStatus {
  return isPilotRequestStatus(value) ? value : "new";
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function SuperAdminPilotRequests({
  initialRequests,
  setUp,
}: {
  initialRequests: PilotRequestRow[];
  setUp: boolean;
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [filter, setFilter] = useState<"all" | PilotRequestStatus>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: requests.length };
    for (const r of requests) c[statusOf(r.status)] = (c[statusOf(r.status)] ?? 0) + 1;
    return c;
  }, [requests]);
  const visible = filter === "all" ? requests : requests.filter((r) => statusOf(r.status) === filter);

  async function patch(id: string, body: { status?: PilotRequestStatus; adminNotes?: string }) {
    setBusyId(id);
    setError("");
    try {
      const json = await saRequest<{ request: PilotRequestRow }>("/api/seniors/super-admin/pilot-requests", {
        method: "PATCH",
        body: { id, ...body },
      });
      setRequests((prev) => prev.map((r) => (r.id === id ? json.request : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update");
    } finally {
      setBusyId(null);
    }
  }

  if (!setUp) {
    return (
      <SaCard title="Pilot requests are not set up yet">
        <p className="text-sm text-neutral-600">
          Apply the database migration to start storing enquiries from the public Request a School Pilot page:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-neutral-900 px-4 py-3 text-xs text-neutral-100">
          npx prisma db execute --file prisma/migrations/20261120130000_pilot_requests/migration.sql{"\n"}npx prisma generate
        </pre>
      </SaCard>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", ...PILOT_REQUEST_STATUSES] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium",
              filter === s
                ? "border-neutral-900 bg-neutral-900 text-white"
                : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50",
            )}
          >
            {s === "all" ? "All" : PILOT_STATUS_LABEL[s]} · {counts[s] ?? 0}
          </button>
        ))}
        <a href="/seniors/request-pilot" target="_blank" rel="noreferrer" className="ml-auto text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:underline">
          Open public form ↗
        </a>
      </div>

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

      <SaCard
        title="School pilot enquiries"
        description="Submitted from /seniors/request-pilot. Newest first."
        bodyClassName="p-0"
      >
        {visible.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-neutral-500">
            {requests.length === 0 ? "No pilot requests yet." : "No requests with this status."}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {visible.map((r) => {
              const status = statusOf(r.status);
              const open = openId === r.id;
              return (
                <li key={r.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <button
                      type="button"
                      className="min-w-0 text-left"
                      onClick={() => {
                        setOpenId(open ? null : r.id);
                        setNotesDraft(r.adminNotes);
                      }}
                      aria-expanded={open}
                    >
                      <p className="font-semibold text-neutral-900">{r.schoolName}</p>
                      <p className="mt-0.5 text-sm text-neutral-600">
                        {r.contactName}
                        {r.contactRole ? ` · ${r.contactRole}` : ""} · {r.city}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-400">
                        {formatWhen(r.createdAt)}
                        {r.board ? ` · ${r.board}` : ""}
                        {r.studentCount ? ` · ${r.studentCount} students` : ""}
                      </p>
                    </button>
                    <div className="flex items-center gap-2">
                      <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium", STATUS_TONE[status])}>
                        {PILOT_STATUS_LABEL[status]}
                      </span>
                      <select
                        aria-label={`Status for ${r.schoolName}`}
                        value={status}
                        disabled={busyId === r.id}
                        onChange={(e) => void patch(r.id, { status: e.target.value as PilotRequestStatus })}
                        className="rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs"
                      >
                        {PILOT_REQUEST_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {PILOT_STATUS_LABEL[s]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {open ? (
                    <div className="mt-3 space-y-3 rounded-lg bg-neutral-50 p-4 text-sm">
                      <div className="flex flex-wrap gap-4">
                        <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1.5 font-medium text-neutral-800 hover:underline">
                          <Mail className="h-4 w-4" /> {r.email}
                        </a>
                        {r.phone ? (
                          <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1.5 font-medium text-neutral-800 hover:underline">
                            <Phone className="h-4 w-4" /> {r.phone}
                          </a>
                        ) : null}
                      </div>
                      {r.message ? <p className="whitespace-pre-wrap text-neutral-700">{r.message}</p> : <p className="text-neutral-400">No message.</p>}
                      <div>
                        <label className="text-xs font-medium text-neutral-600" htmlFor={`notes-${r.id}`}>
                          Internal notes
                        </label>
                        <textarea
                          id={`notes-${r.id}`}
                          rows={2}
                          value={notesDraft}
                          onChange={(e) => setNotesDraft(e.target.value)}
                          className={SA_INPUT}
                          placeholder="Call notes, demo date…"
                        />
                        <button
                          type="button"
                          className={cn(SA_BTN_SECONDARY, "mt-2")}
                          disabled={busyId === r.id || notesDraft === r.adminNotes}
                          onClick={() => void patch(r.id, { adminNotes: notesDraft })}
                        >
                          Save notes
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </SaCard>
    </div>
  );
}
