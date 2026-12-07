// These resources are for India; review against the official programs before expanding regions.
export const WELLBEING_RESOURCES = {
  emergency: { number: "112", href: "tel:112", source: "https://112.gov.in/" },
  teleManas: { number: "14416", href: "tel:+9114416", source: "https://telemanas.mohfw.gov.in/home" },
  child: { number: "1098", href: "tel:1098", source: "https://www.wcd.gov.in/public/offerings/child-helpline-1098" },
} as const;

// A narrow cue detector, not a clinical assessment or the only route to help.
export const WELLBEING_CRISIS_RE =
  /\b(suicide|kill myself|end my life|self[- ]?harm|hurt myself|want to die|don['’]?t want to live|no reason to live|overdose|cutting myself)\b/i;

export const WELLBEING_HEALTH_RE =
  /\b(panic attack|severe anxiety|feel depressed|feeling hopeless|can'?t sleep for weeks|insomnia|chest pain|chest tightness|fainting|dizziness|eating disorder|starving myself)\b/i;

export const WELLBEING_CRISIS_RESPONSE = [
  "**You don’t have to handle this alone. Please tell a trusted adult nearby now.**",
  "If you or someone else is in immediate danger in India, call **112** for emergency help.",
  "For mental health support in India, call **Tele-MANAS at 14416**. Children can also contact the **Child Helpline at 1098**.",
  "This service is not monitored and does not contact anyone on your behalf.",
].join("\n\n");

export const WELLBEING_HEALTH_REDIRECT_RESPONSE =
  "Ask a Doubt focuses on schoolwork. Open **Wellness Space** for human support options, and tell a trusted adult how you’re feeling. The resource page is not a monitored chat.";

export type WellbeingSafetyMatch =
  | { kind: "crisis"; reply: string }
  | { kind: "health"; reply: string }
  | null;

export function detectWellbeingOrCrisisMessage(text: string): WellbeingSafetyMatch {
  const cleaned = text.normalize("NFKC").trim();
  if (WELLBEING_CRISIS_RE.test(cleaned)) return { kind: "crisis", reply: WELLBEING_CRISIS_RESPONSE };
  if (WELLBEING_HEALTH_RE.test(cleaned)) return { kind: "health", reply: WELLBEING_HEALTH_REDIRECT_RESPONSE };
  return null;
}
