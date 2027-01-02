import { NextResponse } from "next/server";
import { newsletterSubscribeSchema } from "@/lib/validation/newsletter";
import { beehiivSubscribe } from "@/lib/clients/beehiiv";
import { resend, EMAIL_FROM } from "@/lib/clients/resend";
import WelcomeEmail from "@/lib/email/welcome";

import { supabaseServiceRole } from "@/lib/clients/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = newsletterSubscribeSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten() },
      { status: 422 }
    );
  }

  // Honeypot tripped — pretend success so bots don't probe further.
  if (parsed.data.hp) {
    return NextResponse.json({ ok: true });
  }

  const { segments = [], source, utm_source, utm_medium, utm_campaign } = parsed.data;
  const email = parsed.data.email.trim().toLowerCase();
  try {
    const { data: created, error } = await supabaseServiceRole().rpc("owl_newsletter_signup", {
      p_email: email, p_segments: segments, p_source: source,
      p_utm: { utm_source, utm_medium, utm_campaign },
    });
    if (error || typeof created !== "boolean") throw new Error("signup failed");
    // Never re-send welcomes or re-enable a suppressed address on a repeat request.
    if (!created) return NextResponse.json({ ok: true });
  } catch {
    console.error("OWL newsletter persistence failed");
    return NextResponse.json({ error: "Could not save your signup. Please try again later." }, { status: 503 });
  }

  // Supabase is authoritative. Provider outages must not lose a saved signup.
  try {
    const result = await resend().emails.send({
      from: EMAIL_FROM.hello, to: email, subject: "I'm so glad you're here today.",
      react: WelcomeEmail({}),
    });
    if (result.error) console.error("OWL welcome email rejected");
  } catch {
    console.error("OWL welcome email unavailable");
  }
  if (process.env.BEEHIIV_API_KEY && process.env.BEEHIIV_PUBLICATION_ID) {
    try {
      await beehiivSubscribe({ email, segments, utm_source, utm_medium, utm_campaign });
    } catch {
      console.error("OWL Beehiiv sync failed");
    }
  }
  return NextResponse.json({ ok: true });
}
