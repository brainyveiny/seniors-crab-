export const WELLBEING_CRISIS_RE =
  /\b(suicide|kill myself|end my life|self[- ]?harm|hurt myself|want to die|no reason to live|overdose)\b/i;

export const WELLBEING_HEALTH_RE =
  /\b(panic attack|severe anxiety|feel depressed|feeling hopeless|can'?t sleep for weeks|insomnia|chest pain|chest tightness|fainting|dizziness|eating disorder|starving myself|cutting myself)\b/i;

export const WELLBEING_CRISIS_RESPONSE = `**I'm really glad you spoke up. You don't have to carry this alone.**

If you are feeling overwhelmed to the point of wanting to hurt yourself, please reach out to a real person right now:

* **Tele-MANAS (India 24/7 Mental Health Helpline):** Call **14416** or **1800-891-4416** (free, confidential)
* **Kiran Helpline:** **1800-599-0019**
* **Childline India:** **1098**
* **Someone nearby:** Tell a parent, guardian, teacher, or school counselor right now—even just saying *"I'm not okay and I need help"* is enough.

If you are in immediate physical danger, please call emergency services (**112**) or go to the nearest hospital emergency room.`;

export const WELLBEING_HEALTH_REDIRECT_RESPONSE = `Ask a Doubt focuses only on your school curriculum topics. For stress, anxiety, sleep trouble, or physical discomfort, please visit your **Wellness Space** (` + "`Wellness Space`" + ` in the sidebar) to talk confidentially, and let a parent, guardian, teacher, or school counselor/nurse know so you get proper care. If it feels urgent, contact a doctor or Tele-MANAS at **14416**.`;

export type WellbeingSafetyMatch =
  | { kind: "crisis"; reply: string }
  | { kind: "health"; reply: string }
  | null;

export function detectWellbeingOrCrisisMessage(text: string): WellbeingSafetyMatch {
  const cleaned = text.trim();
  if (!cleaned) return null;
  if (WELLBEING_CRISIS_RE.test(cleaned)) {
    return { kind: "crisis", reply: WELLBEING_CRISIS_RESPONSE };
  }
  if (WELLBEING_HEALTH_RE.test(cleaned)) {
    return { kind: "health", reply: WELLBEING_HEALTH_REDIRECT_RESPONSE };
  }
  return null;
}
