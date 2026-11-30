/** Pure validation for the public "Request a School Pilot" form (no imports: unit-tested). */

export const PILOT_REQUEST_STATUSES = [
  "new",
  "contacted",
  "scheduled",
  "converted",
  "declined",
] as const;
export type PilotRequestStatus = (typeof PILOT_REQUEST_STATUSES)[number];

export const PILOT_STATUS_LABEL: Record<PilotRequestStatus, string> = {
  new: "New",
  contacted: "Contacted",
  scheduled: "Demo scheduled",
  converted: "Converted",
  declined: "Declined",
};

export const PILOT_CONTACT_ROLES = [
  "Principal",
  "Vice principal",
  "Academic coordinator",
  "Teacher",
  "School owner / trustee",
  "Other",
] as const;

export const PILOT_BOARDS = ["CBSE", "ICSE / ISC", "State board", "IB", "Cambridge", "Other"] as const;

export const PILOT_STUDENT_COUNTS = ["Under 200", "200–500", "500–1,000", "1,000–2,500", "2,500+"] as const;

export type PilotRequestInput = {
  schoolName: string;
  contactName: string;
  contactRole: string;
  email: string;
  phone: string;
  city: string;
  board: string;
  studentCount: string;
  message: string;
};

export const PILOT_LIMITS = {
  schoolName: 160,
  contactName: 120,
  contactRole: 60,
  email: 160,
  phone: 24,
  city: 80,
  board: 40,
  studentCount: 30,
  message: 2000,
} as const;

export function isPilotRequestStatus(value: unknown): value is PilotRequestStatus {
  return typeof value === "string" && (PILOT_REQUEST_STATUSES as readonly string[]).includes(value);
}

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Normalise and validate a raw form body. Returns the cleaned input or a map of
 * field -> error message (first error per field).
 */
export function validatePilotRequest(
  raw: Record<string, unknown>,
): { ok: true; value: PilotRequestInput } | { ok: false; errors: Partial<Record<keyof PilotRequestInput, string>> } {
  const value: PilotRequestInput = {
    schoolName: clean(raw.schoolName, PILOT_LIMITS.schoolName),
    contactName: clean(raw.contactName, PILOT_LIMITS.contactName),
    contactRole: clean(raw.contactRole, PILOT_LIMITS.contactRole),
    email: clean(raw.email, PILOT_LIMITS.email).toLowerCase(),
    phone: clean(raw.phone, PILOT_LIMITS.phone),
    city: clean(raw.city, PILOT_LIMITS.city),
    board: clean(raw.board, PILOT_LIMITS.board),
    studentCount: clean(raw.studentCount, PILOT_LIMITS.studentCount),
    message:
      typeof raw.message === "string" ? raw.message.trim().slice(0, PILOT_LIMITS.message) : "",
  };
  const errors: Partial<Record<keyof PilotRequestInput, string>> = {};
  if (value.schoolName.length < 2) errors.schoolName = "Enter your school's name.";
  if (value.contactName.length < 2) errors.contactName = "Enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.email)) errors.email = "Enter a valid email address.";
  if (value.phone && !/^\+?[0-9 ()-]{7,20}$/.test(value.phone)) errors.phone = "Enter a valid phone number.";
  if (value.city.length < 2) errors.city = "Enter your city.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}
