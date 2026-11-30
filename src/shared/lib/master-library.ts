/**
 * Master content library workflow rules (pure; unit-tested).
 * draft -> submitted -> approved | rejected; rejected -> (edit) -> submitted.
 */
export type MasterStatus = "draft" | "submitted" | "approved" | "rejected";
export type MasterActorRole = "teacher" | "school-admin";
export type MasterAction = "edit" | "submit" | "approve" | "reject" | "delete" | "apply";

export const MASTER_STATUSES: MasterStatus[] = ["draft", "submitted", "approved", "rejected"];
export const MASTER_BLOCK_TYPES = [
  "notes",
  "worksheet",
  "practice_question",
  "practice",
  "revision_note",
  "revision",
  "model_answer",
  "previous_paper",
  "misconception",
] as const;
export type MasterBlockType = (typeof MASTER_BLOCK_TYPES)[number];
export type MasterBlock = { contentType: MasterBlockType; title: string; body: string };

export function isMasterStatus(value: unknown): value is MasterStatus {
  return typeof value === "string" && (MASTER_STATUSES as string[]).includes(value);
}

/** Whether `actor` may perform `action` on an item; returns an error message or null. */
export function masterActionError(
  action: MasterAction,
  item: { status: MasterStatus; authorId: string },
  actor: { id: string; role: MasterActorRole },
): string | null {
  const isAdmin = actor.role === "school-admin";
  const isAuthor = item.authorId === actor.id;
  switch (action) {
    case "edit":
      if (item.status === "approved" && !isAdmin) return "Approved content can only be changed by the school admin.";
      if (item.status === "submitted" && !isAdmin) return "This is waiting for approval. Ask the school admin to reject it if you need changes.";
      if (!isAuthor && !isAdmin) return "Only the author or the school admin can edit this.";
      return null;
    case "submit":
      if (!isAuthor && !isAdmin) return "Only the author can submit this for approval.";
      if (item.status !== "draft" && item.status !== "rejected") return "Only drafts or rejected items can be submitted.";
      return null;
    case "approve":
    case "reject":
      if (!isAdmin) return "Only the school admin can review master content.";
      if (action === "approve" && item.status === "approved") return "This is already approved.";
      if (action === "approve" && item.status !== "submitted" && !isAuthor) {
        return "The author has not submitted this for approval yet.";
      }
      if (action === "reject" && item.status !== "submitted") return "Only submitted items can be rejected.";
      return null;
    case "delete":
      if (isAdmin) return null;
      if (!isAuthor) return "Only the author or the school admin can delete this.";
      if (item.status === "approved" || item.status === "submitted") return "Ask the school admin to remove submitted or approved content.";
      return null;
    case "apply":
      return item.status === "approved" ? null : "Only approved master content can be used in a class.";
  }
}

export function normalizeMasterBlocks(value: unknown): MasterBlock[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((raw) => (raw ?? {}) as Record<string, unknown>)
    .map((b) => ({
      contentType: (MASTER_BLOCK_TYPES as readonly string[]).includes(String(b.contentType))
        ? (String(b.contentType) as MasterBlockType)
        : "notes",
      title: String(b.title ?? "").trim().slice(0, 200),
      body: String(b.body ?? "").slice(0, 100_000),
    }))
    .filter((b) => b.title || b.body.trim())
    .slice(0, 40);
}

export function splitMasterList(value: unknown, max = 40): string[] {
  const items = Array.isArray(value) ? value.map(String) : String(value ?? "").split(/[\n,]/);
  return [...new Set(items.map((v) => v.trim()).filter(Boolean))].slice(0, max);
}
