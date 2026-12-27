import { NextResponse } from "next/server";
import { newsletterSubscribeSchema } from "@/lib/validation/newsletter";
import { beehiivSubscribe } from "@/lib/clients/beehiiv";
/**
 * POST /api/newsletter/subscribe
 * Public endpoint. Used by every signup form (homepage, footer, printable
 * gate, blog, video page, shop).
 *
 * Flow:
 *  1. Validate via zod (newsletterSubscribeSchema).
 *  2. Subscribe to Beehiiv with segment + UTM data.
 *  3. Use only the mailing provider’s welcome flow.
 *  4. Return { ok: true } or { error } to the caller.
 *
 * Honeypot field `hp` blocks bots silently.
 */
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

  const beehiivConfigured = !!process.env.BEEHIIV_API_KEY && !!process.env.BEEHIIV_PUBLICATION_ID;
  if (!beehiivConfigured) return NextResponse.json({ error: "Newsletter signup is temporarily unavailable." }, { status: 503 });
  try {
    if (beehiivConfigured) {
      await beehiivSubscribe({
        email: parsed.data.email,
        segments: parsed.data.segments,
        utm_source: parsed.data.utm_source,
        utm_medium: parsed.data.utm_medium,
        utm_campaign: parsed.data.utm_campaign,
      });
    }



    return NextResponse.json({ ok: true });
  } catch {
    console.error("[newsletter/subscribe] provider request failed");
    return NextResponse.json({ error: "Signup is unavailable. Please try again later." }, { status: 503 });
  }
}
