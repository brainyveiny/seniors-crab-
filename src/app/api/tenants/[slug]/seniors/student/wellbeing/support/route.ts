import { NextResponse } from "next/server";
import {
  detectWellbeingOrCrisisMessage,
  WELLBEING_RESOURCES,
} from "@/shared/lib/wellbeing-safety";

const headers = { "Cache-Control": "no-store" };
const MAX_BYTES = 8192;

/** Public, fixed resources; no identity, database, model, or quota required. */
export function GET() {
  return NextResponse.json({ mode: "resources", monitored: false, resources: WELLBEING_RESOURCES }, { headers });
}

/** Older clients get fixed guidance, never a model response or a stored conversation. */
export async function POST(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return GET();
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        return GET();
      }
      chunks.push(value);
    }
    const value: unknown = JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
    const message = value && typeof value === "object" && "message" in value && typeof value.message === "string"
      ? value.message : "";
    const safety = detectWellbeingOrCrisisMessage(message);
    return NextResponse.json({
      mode: "resources",
      monitored: false,
      resources: WELLBEING_RESOURCES,
      crisisSupport: safety?.kind === "crisis",
      reply: safety?.kind === "crisis" ? safety.reply :
        "This is a resource page, not a monitored chat. If you want to talk, reach out to a trusted adult or a school counselor. You can find contact options below.",
    }, { headers });
  } catch {
    return GET();
  } finally {
    reader.releaseLock();
  }
}
