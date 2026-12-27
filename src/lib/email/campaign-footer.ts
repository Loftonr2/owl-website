import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

function signature(id: string, key: string) {
  return createHmac("sha256", key).update("owl-marketing-opt-out-v1/" + id).digest("hex");
}

export function subscriber(token: string) {
  const key = process.env.OWL_UNSUBSCRIBE_SECRET;
  const match = /^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.([a-f0-9]{64})$/.exec(token);
  if (!key || key.length < 32 || !match) return null;
  const [, id, sig] = match;
  return timingSafeEqual(Buffer.from(signature(id, key)), Buffer.from(sig)) ? id : null;
}

export function campaignBody(html: string, id: string, address: string, key: string) {
  const url = "https://www.owlsingtogether.com/api/newsletter/unsubscribe?t=" + id + "." + signature(id, key);
  const postal = address.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const footer = '<div style="background:white;color:#162636;padding:16px;font:16px/1.5 Arial">OWL Sing Together · ' + postal + '<br><a style="color:#003a70;text-decoration:underline" href="' + url + '">Unsubscribe from OWL campaign emails</a></div>';
  const content = html.replace(/href=(["'])(?:https:\/\/(?:www\.)?owlsingtogether\.com)?\/(?:api\/newsletter\/)?unsubscribe\1/gi, () => 'href="' + url + '"');
  return /<\/body>/i.test(content) ? content.replace(/<\/body>/i, () => footer + "</body>") : content + footer;
}
