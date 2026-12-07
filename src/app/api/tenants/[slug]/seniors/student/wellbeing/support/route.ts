import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isApiError, requireStudentApi } from "@/infrastructure/seniors/seniors-api-auth";
import {
  completeSeniorsChat,
  isSeniorsLlmConfigured,
  SeniorsLlmError,
  type LlmChatMessage,
} from "@/infrastructure/ai/seniors-llm";
import { getPrismaClient } from "@/infrastructure/database/prisma";
import { enforceDistributedRateLimit } from "@/infrastructure/seniors/rate-limit";
import {
  WELLBEING_CRISIS_RE,
  WELLBEING_CRISIS_RESPONSE,
} from "@/shared/lib/wellbeing-safety";

type RouteContext = { params: Promise<{ slug: string }> };

const SYSTEM_PROMPT = `You are a warm, calm, grounded school wellness counselor talking 1-on-1 with a student in a private space.
They may come to you with stress, exam anxiety, sleep trouble, burnout, focus issues, or physical/emotional discomfort.

STRICT RULES (FOLLOW WITHOUT EXCEPTION):
1. Focus ONLY on student health, mental wellbeing, stress, sleep, or study-life balance. If the user asks about anything unrelated (coding, entertainment, general trivia, or non-wellness topics), politely refuse and redirect them back to their wellbeing or to Ask a Doubt for school notes.
2. SOUND LIKE A REAL HUMAN, NOT AN AI TEMPLATE:
   - Write in warm, natural, conversational plain text (2–3 short, easy-to-read paragraphs, or simple numbered steps when practical).
   - NEVER use robotic section headings (like "Understanding your situation", "What may be happening", "What you can do right now", or "When to reach out").
   - NEVER use markdown asterisks (**) or bullet-point walls.
   - Remember and refer naturally to earlier messages in the conversation so the student feels heard.
3. Give practical, evidence-based coping steps tailored to their exact words (e.g., 4-4-4-4 box breathing, stepping away from screens for 15 minutes, breaking overwhelm into one small 10-minute task, resting/hydrating).
4. MEDICAL SAFETY BOUNDARY:
   - Never diagnose a medical or mental health condition.
   - NEVER prescribe, suggest, or recommend any medication, tablets, pills, or supplements.
   - If the student mentions physical symptoms (like fever, persistent pain, dizziness, chest tightness, fainting, or multi-week insomnia/low mood), clearly advise them to tell a parent or school nurse and consult a qualified doctor if it feels serious or doesn't improve.`;

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const auth = await requireStudentApi(request, slug);
  if (isApiError(auth)) return auth;

  const limited = await enforceDistributedRateLimit(
    [{ key: `wellbeing:${auth.session.userId}`, maxRequests: 20, windowMs: 60 * 60 * 1000 }],
    "You've reached your hourly limit for wellness messages. Please take a break and try again later.",
  );
  if (limited) return limited;

  try {
    const body = (await request.json()) as {
      message?: string;
      history?: { role?: string; content?: string }[];
    };
    const message = (body.message ?? "").trim().slice(0, 2000);
    if (!message) {
      return NextResponse.json({ error: "Please share what you are going through." }, { status: 400 });
    }

    const prisma = getPrismaClient();

    if (WELLBEING_CRISIS_RE.test(message)) {
      await prisma.seniorsAnalyticsEvent.create({
        data: {
          tenantId: auth.tenantId,
          eventType: "wellbeing_crisis_support_shown",
          userId: auth.session.userId,
          role: "student",
          metadata: { triggered: true },
        },
      });
      return NextResponse.json({
        reply: WELLBEING_CRISIS_RESPONSE,
        crisisSupport: true,
      });
    }

    if (!isSeniorsLlmConfigured()) {
      return NextResponse.json(
        {
          error:
            "AI wellness support is currently offline (no AI key configured). Please talk to your school counselor, parent, or call Tele-MANAS at 14416.",
        },
        { status: 503 },
      );
    }

    const history: LlmChatMessage[] = (body.history ?? [])
      .slice(-8)
      // M-8: Only allow user-role turns from client to prevent assistant-turn injection
      .filter((h) => h.role === "user" && typeof h.content === "string")
      .map((h) => ({
        role: "user" as const,
        content: (h.content ?? "").slice(0, 2000),
      }));

    const reply = await completeSeniorsChat([
      { role: "system", content: SYSTEM_PROMPT },
      ...history,
      { role: "user", content: message },
    ]);

    await prisma.seniorsAnalyticsEvent.create({
      data: {
        tenantId: auth.tenantId,
        eventType: "wellbeing_ai_session",
        userId: auth.session.userId,
        role: "student",
        metadata: { messageLength: message.length },
      },
    });

    return NextResponse.json({
      reply,
      crisisSupport: false,
    });
  } catch (err) {
    if (err instanceof SeniorsLlmError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not generate support response" },
      { status: 500 },
    );
  }
}
