type SendResult = {
  status: "sent" | "queued_dev" | "failed";
  provider?: string;
  providerId?: string;
  errorMessage?: string;
  fromEmail?: string;
};

function platformFromEmail(): string {
  const raw =
    process.env.SENIORS_EMAIL_FROM?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    "Seniors <noreply@example.com>";
  return raw.includes("<") ? raw : `Seniors <${raw}>`;
}

/** Platform OTP / system emails -uses env `RESEND_API_KEY`. */
export async function sendPlatformEmail(input: {
  to: string;
  subject: string;
  html: string;
  templateKey: string;
}): Promise<SendResult> {
  if (process.env.SENIORS_ISOLATED_TEST_DB === "1") {
    console.info("[email:isolated-test] external delivery disabled -", input.templateKey);
    return { status: "queued_dev", provider: "isolated-test" };
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (!resendApiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.info("[email:dev] RESEND_API_KEY missing -", input.templateKey);
      return { status: "queued_dev", provider: "dev", errorMessage: "RESEND_API_KEY is not set" };
    }
    return {
      status: "failed",
      provider: "resend",
      errorMessage: "RESEND_API_KEY is not set in environment",
    };
  }

  const fromEmail = platformFromEmail();
  const replyTo = process.env.EMAIL_REPLY_TO?.trim();

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });

    const data = (await response.json().catch(() => null)) as { id?: string } | null;
    if (!response.ok || !data?.id) {
      return {
        status: "failed",
        provider: "resend",
        fromEmail,
        errorMessage: `Email provider did not accept the request (HTTP ${response.status}).`,
      };
    }
    return { status: "sent", provider: "resend", providerId: data.id, fromEmail };
  } catch (error) {
    return {
      status: "failed",
      provider: "resend",
      fromEmail,
      errorMessage: "Email provider could not be reached in time.",
    };
  }
}
