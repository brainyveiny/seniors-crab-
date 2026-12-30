export const CURRENT_NOTICE_VERSION = "2026-12-30-v1";

export const CONSENT_FEATURES = [
  "core_academic",
  "live_ai",
  "messaging",
  "live_mic",
  "scheduled_materials",
  "wellbeing_sharing",
  "media_photos",
] as const;

export type ConsentFeature = (typeof CONSENT_FEATURES)[number];

export type ConsentStatus = "granted" | "withdrawn" | "expired";
export type ConsentMethod = "parent_portal" | "school_assisted_paper_recorded";

export interface ConsentFeatureNotice {
  feature: ConsentFeature;
  title: string;
  labelKn: string;
  requiredForSchool: boolean;
  optionalFeatureOffByDefault: boolean;
  whatData: string;
  whyNeeded: string;
  retention: string;
  withdrawalEffect: string;
}

export const CONSENT_FEATURE_NOTICES: Record<ConsentFeature, ConsentFeatureNotice> = {
  core_academic: {
    feature: "core_academic",
    title: "Core academic records",
    labelKn: "ಮೂಲ ಶೈಕ್ಷಣಿಕ ದಾಖಲೆಗಳು",
    requiredForSchool: true,
    optionalFeatureOffByDefault: false,
    whatData: "Student name, class, roll number, attendance, homework, quizzes, exam marks, and report cards.",
    whyNeeded: "To run day-to-day classroom learning, attendance, grading, and parent progress updates.",
    retention: "Kept according to your school's academic retention policy (default 5 years) unless erased by an approved request.",
    withdrawalEffect: "Flags the student account for school review. New academic data processing pauses until resolved with the school.",
  },
  live_ai: {
    feature: "live_ai",
    title: "Live AI doubt helper",
    labelKn: "ಲೈವ್ AI ಸಂದೇಹ ಸಹಾಯಕ",
    requiredForSchool: false,
    optionalFeatureOffByDefault: true,
    whatData: "Student's typed doubt question and matching excerpts from published school notes.",
    whyNeeded: "Optional AI-assisted answers grounded in teacher-approved notes. Currently disabled platform-wide.",
    retention: "AI threads are kept up to 30 days by default; offline safety responses are not sent to any AI provider.",
    withdrawalEffect: "Immediately blocks any live AI provider call for your child even if the school enables the feature flag.",
  },
  messaging: {
    feature: "messaging",
    title: "Encrypted school messaging",
    labelKn: "ಎನ್‌ಕ್ರಿಪ್ಟ್ ಮಾಡಿದ ಶಾಲಾ ಸಂದೇಶಗಳು",
    requiredForSchool: false,
    optionalFeatureOffByDefault: true,
    whatData: "Encrypted message envelopes, approved device fingerprints, and safety report metadata only (no plaintext stored).",
    whyNeeded: "Optional communication within permitted school relationships. Currently disabled platform-wide.",
    retention: "Metadata retained per school safeguarding policy; encrypted history remains on verified devices.",
    withdrawalEffect: "Immediately blocks new messaging sessions for your child even if messaging flags are turned on.",
  },
  live_mic: {
    feature: "live_mic",
    title: "Live classroom microphone & captions",
    labelKn: "ಲೈವ್ ಮೈಕ್ರೊಫೋನ್ ಮತ್ತು ಶೀರ್ಷಿಕೆಗಳು",
    requiredForSchool: false,
    optionalFeatureOffByDefault: true,
    whatData: "Temporary in-browser audio transcription during a live class. Raw captions are kept in memory only.",
    whyNeeded: "Optional accessibility captions in live classes. Currently disabled platform-wide.",
    retention: "No raw microphone audio or auto-captions are stored on servers.",
    withdrawalEffect: "Immediately blocks microphone caption activation for your child.",
  },
  scheduled_materials: {
    feature: "scheduled_materials",
    title: "Scheduled exam materials",
    labelKn: "ನಿಗದಿತ ಪರೀಕ್ಷಾ ಸಾಮಗ್ರಿಗಳು",
    requiredForSchool: false,
    optionalFeatureOffByDefault: true,
    whatData: "Encrypted PDF download pack and release-time unlock logs for assigned class topics.",
    whyNeeded: "Optional timed release of school notes and exam papers. Currently disabled platform-wide.",
    retention: "Removed after close window per school retention policy.",
    withdrawalEffect: "Immediately blocks your child from downloading or unlocking scheduled materials.",
  },
  wellbeing_sharing: {
    feature: "wellbeing_sharing",
    title: "Wellbeing mood sharing with school",
    labelKn: "ಶಾಲೆಯೊಂದಿಗೆ ಮನಃಸ್ಥಿತಿ ಹಂಚಿಕೆ",
    requiredForSchool: false,
    optionalFeatureOffByDefault: false,
    whatData: "Selected mood tag (calm, focused, tired, stressed) — no free-text notes or clinical records.",
    whyNeeded: "Allows your child to optionally share a mood check-in with assigned teachers or school admin.",
    retention: "Default 90 days per school retention policy.",
    withdrawalEffect: "Immediately stops mood check-ins from being shared with teachers or school admins.",
  },
  media_photos: {
    feature: "media_photos",
    title: "Homework & classroom media uploads",
    labelKn: "ಮನೆಕೆಲಸ ಮತ್ತು ಚಿತ್ರ ಅಪ್‌ಲೋಡ್‌ಗಳು",
    requiredForSchool: false,
    optionalFeatureOffByDefault: false,
    whatData: "Images or PDFs uploaded by the student or teacher for assignments (private, school-scoped).",
    whyNeeded: "Supports worksheet submission and teacher feedback.",
    retention: "Default 1 year per school retention policy.",
    withdrawalEffect: "Prevents new optional media uploads linked to your child's profile until consent is restored.",
  },
};

export const DEFAULT_RETENTION_POLICY = {
  academicDays: 1825,
  wellbeingDays: 90,
  aiDoubtDays: 30,
  mediaDays: 365,
  deletionSlaDays: 30,
  legalHoldDefault: false,
  noticeVersion: CURRENT_NOTICE_VERSION,
};

export function isConsentFeature(value: unknown): value is ConsentFeature {
  return typeof value === "string" && (CONSENT_FEATURES as readonly string[]).includes(value);
}

export function sanitizeEvidenceRef(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/[^\w\-/.:# ]/g, "").slice(0, 120);
}
