"use client";

import cardStyles from "../shared/outlined-card.module.css";
import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileUp, Loader2 } from "lucide-react";
import { useSeniorsSite } from "@/presentation/components/website/TenantSiteShell";
import { ROSTER_CSV_TEMPLATE } from "@/shared/lib/roster-csv";
import {
  CreatedInvitesNotice,
  type CreatedInvite,
} from "@/presentation/components/templates/seniors/school-admin/PeopleTableTools";

type PreviewRow = {
  line: number;
  role: string;
  fullName: string;
  email: string;
  phone: string;
  classLabel: string;
  rollNumber: string;
  parentOf: string[];
  assignments: string[];
  errors: string[];
  skipped: string | null;
  linkExistingParent: boolean;
};
type Preview = { headerErrors: string[]; valid: number; invalid: number; skipped: number; rows: PreviewRow[] };
type ImportResult = {
  headerErrors: string[];
  created: number;
  linked: number;
  skipped: number;
  failed: number;
  results: { line: number; role: string; fullName: string; email: string; ok: boolean; error?: string; inviteUrl?: string; note?: string }[];
};

const BTN =
  "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E5E5] bg-white px-3 text-sm font-semibold text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60";
const PRIMARY =
  "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--sp-brand,#C1121F)] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60";

/**
 * One CSV for the whole roster: teachers (with class/subject assignments),
 * students (with class) and parents (linked to their children). Preview shows
 * per-row validation errors; import creates the valid rows and returns
 * single-use activation links (no passwords).
 */
export function SchoolAdminRosterImportPage() {
  const ctx = useSeniorsSite();
  const api = `/api/tenants/${encodeURIComponent(ctx.tenant)}/seniors/school-admin/roster-import`;
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<"" | "preview" | "import">("");
  const [error, setError] = useState("");
  const [sync, setSync] = useState(false);

  async function post(mode: "preview" | "import") {
    setBusy(mode);
    setError("");
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, csv, sync }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: string };
      if (!res.ok) throw new Error(json.error || "Request failed");
      if (mode === "preview") {
        setPreview(json as unknown as Preview);
        setResult(null);
      } else {
        setResult(json as unknown as ImportResult);
        setPreview(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy("");
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Please choose a .csv file.");
      return;
    }
    setCsv(await file.text());
    setFileName(file.name);
    setPreview(null);
    setResult(null);
  }

  function downloadTemplate() {
    const blob = new Blob([ROSTER_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "roster-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const invites: CreatedInvite[] = (result?.results ?? [])
    .filter((r) => r.ok && r.inviteUrl)
    .map((r) => ({ name: `${r.fullName} (${r.role})`, email: r.email, url: r.inviteUrl! }));

  return (
    <div className="space-y-5">
      <div className={`rounded-2xl border p-5 ${cardStyles.surface} ${cardStyles.purple}`}>
        <h2 className="text-base font-bold text-[#111111]">1. Prepare your CSV</h2>
        <p className="mt-1 text-sm text-[#6B7280]">
          One row per person. Columns: <code>role</code> (student, teacher or parent),{" "}
          <code>fullName</code>, <code>email</code>, <code>phone</code>, <code>class</code> (students),{" "}
          <code>rollNumber</code>, <code>parentOf</code> (parents: student emails separated by ;) and{" "}
          <code>teaches</code> (teachers: &quot;Class 8 A: Science; Class 9 A: Science&quot;). No passwords:
          every new account gets a single-use activation link.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={BTN} onClick={downloadTemplate}>
            <Download className="h-4 w-4" /> Download template
          </button>
          <button type="button" className={BTN} onClick={() => fileRef.current?.click()}>
            <FileUp className="h-4 w-4" /> {fileName ? `Replace ${fileName}` : "Upload CSV"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <textarea
          value={csv}
          onChange={(e) => {
            setCsv(e.target.value);
            setPreview(null);
            setResult(null);
          }}
          rows={8}
          placeholder={ROSTER_CSV_TEMPLATE}
          aria-label="Roster CSV"
          className="mt-3 w-full rounded-xl border border-[#E5E5E5] bg-white px-3 py-2.5 font-mono text-xs text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#C1121F] focus:outline-none"
        />
        <p className="mt-2 text-xs text-[#6B7280]">
          SIS export? Files without a role column are read as one student per row. Grade and section
          columns form the class, and guardianName, guardianEmail and guardianPhone create a linked parent.
        </p>
        <label className="mt-3 flex items-start gap-2 text-sm text-[#374151]">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={sync}
            onChange={(e) => {
              setSync(e.target.checked);
              setPreview(null);
              setResult(null);
            }}
          />
          <span>
            SIS sync mode: skip people who already have an account and link new children to existing
            parents, so the same export can be imported again safely.
          </span>
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={PRIMARY} disabled={!csv.trim() || busy !== ""} onClick={() => void post("preview")}>
            {busy === "preview" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Preview and validate
          </button>
        </div>
        {error ? (
          <p className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-sm text-[#B91C1C]">{error}</p>
        ) : null}
      </div>

      {preview ? (
        <div className={`rounded-2xl border p-5 ${cardStyles.surface} ${cardStyles.purple}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#111111]">2. Review</h2>
            {preview.headerErrors.length === 0 ? (
              <div className="flex items-center gap-3 text-sm">
                <span className="font-semibold text-[#15803D]">{preview.valid} ready</span>
                <span className="font-semibold text-[#B91C1C]">{preview.invalid} with errors</span>
                {preview.skipped ? (
                  <span className="font-semibold text-[#6B7280]">{preview.skipped} skipped</span>
                ) : null}
                <button
                  type="button"
                  className={PRIMARY}
                  disabled={preview.valid === 0 || busy !== ""}
                  onClick={() => void post("import")}
                >
                  {busy === "import" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Import {preview.valid} valid row{preview.valid === 1 ? "" : "s"}
                </button>
              </div>
            ) : null}
          </div>
          {preview.headerErrors.length > 0 ? (
            <ul className="mt-3 space-y-1 text-sm text-[#B91C1C]">
              {preview.headerErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[11px] uppercase tracking-wide text-[#6B7280]">
                    <th className="py-2 pr-3">Line</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Class / links</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.line} className="border-b border-[#F3F4F6] align-top">
                      <td className="py-2 pr-3 text-[#6B7280]">{r.line}</td>
                      <td className="py-2 pr-3 capitalize text-[#111827]">{r.role || "—"}</td>
                      <td className="py-2 pr-3 text-[#111827]">{r.fullName || "—"}</td>
                      <td className="py-2 pr-3 text-[#374151]">{r.email || "—"}</td>
                      <td className="py-2 pr-3 text-xs text-[#4B5563]">
                        {r.role === "student"
                          ? [r.classLabel, r.rollNumber].filter(Boolean).join(" · ")
                          : r.role === "parent"
                            ? r.parentOf.join(", ")
                            : r.assignments.join(", ")}
                      </td>
                      <td className="py-2">
                        {r.skipped ? (
                          <span className="text-xs font-semibold text-[#6B7280]">Skipped: {r.skipped}</span>
                        ) : r.errors.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                            <CheckCircle2 className="h-3.5 w-3.5" />{" "}
                            {r.linkExistingParent ? "Link to existing parent" : "Ready"}
                          </span>
                        ) : (
                          <ul className="space-y-0.5 text-xs text-[#B91C1C]">
                            {r.errors.map((e) => (
                              <li key={e} className="flex gap-1">
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {e}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {result ? (
        <div className="space-y-3">
          <div className={`rounded-2xl border p-5 text-sm text-[#374151] ${cardStyles.surface} ${cardStyles.purple}`}>
            <h2 className="text-base font-bold text-[#111111]">3. Done</h2>
            <p className="mt-1">
              Created {result.created} account{result.created === 1 ? "" : "s"}.
              {result.linked ? ` Updated ${result.linked} existing parent${result.linked === 1 ? "" : "s"}.` : ""}
              {result.skipped ? ` Skipped ${result.skipped} row${result.skipped === 1 ? "" : "s"} with errors.` : ""}
              {result.failed ? ` ${result.failed} failed.` : ""}
            </p>
            {result.results.some((r) => !r.ok) ? (
              <ul className="mt-2 space-y-1 text-xs text-[#B91C1C]">
                {result.results
                  .filter((r) => !r.ok)
                  .map((r) => (
                    <li key={r.line}>
                      Line {r.line} ({r.email || "no email"}): {r.error}
                    </li>
                  ))}
              </ul>
            ) : null}
          </div>
          <CreatedInvitesNotice invites={invites} onClose={() => setResult(null)} />
        </div>
      ) : null}
    </div>
  );
}
