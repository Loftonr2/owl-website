import { subscriber } from "@/lib/email/campaign-footer";
import { supabaseServiceRole } from "@/lib/clients/supabase-server";
import type { ServiceClient } from "@/lib/cron/runner";

export const runtime = "nodejs";
function page(message: string, status = 200, confirm = false) {
  const form = confirm ? '<form method="post"><button type="submit">Unsubscribe from OWL campaign emails</button></form>' : "";
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OWL email preferences</title><main><h1>OWL email preferences</h1><p>' + message + '</p>' + form + '<p><a href="/">OWL home</a></p></main></html>', {
    status, headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"private, no-store", "Referrer-Policy":"no-referrer", "Content-Security-Policy":"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" }
  });
}
function lookup(request: Request) {
  return subscriber(new URL(request.url).searchParams.get("t") || "");
}
const invalid = () => page("This link is incomplete. Use the personalized link in your latest campaign email or contact OWL.",400);
export function GET(request: Request) {
  return lookup(request) ? page("Confirm to stop messages from this campaign list. Your account is unaffected.",200,true) : invalid();
}
export async function POST(request: Request) {
  const id = lookup(request);
  if (!id) return invalid();
  try {
    const db = supabaseServiceRole() as unknown as ServiceClient;
    const { error } = await db.from("newsletter_subscribers").update({
      status:"unsubscribed", unsubscribed_at:new Date().toISOString()
    }).eq("id",id).in("status",["active","pending"]);
    if (!error) return page("You are opted out of this OWL campaign list.");
  } catch { /* Do not log recipient data. */ }
  return page("We could not save this change. Please retry or contact OWL.",503);
}
