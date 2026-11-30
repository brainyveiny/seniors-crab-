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

type RouteContext = { params: Promise<{ slug: string }> };

const CRISIS_RE =
  /\b(suicide|kill myself|end my life|self[- ]?harm|hurt myself|want to die|no reason to live|overdose)\b/i;

const CRISIS_RESPONSE = `**I'm really glad you spoke up. You don't have to carry this alone.**

If you are feeling overwhelmed to the point of wanting to hurt yourself, please reach out to a real person right now:

* **Tele-MANAS (India 24/7 Mental Health Helpline):** Call **14416** or **1800-891-4416** (free, confidential)
* **Kiran Helpline:** **1800-599-0019**
* **Childline India:** **1098**
* **Someone nearby:** Tell a parent, guardian, teacher, or school counselor right now—even just saying *"I'm not okay and I need help"* is enough.

If you are in immediate physical danger, please call emergency services (**112**) or go to the nearest hospital emergency room.`;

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

    if (CRISIS_RE.test(message)) {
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
        reply: CRISIS_RESPONSE,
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
      .filter((h) => (h.role === "user" || h.role === "assistant") && typeof h.content === "string")
      .map((h) => ({
        role: h.role === "assistant" ? ("assistant" as const) : ("user" as const),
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
