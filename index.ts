// Deployed only after configuring the isolated staging project.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import webpush from "npm:web-push@3.6.7";
import { timingSafeEqual } from "node:crypto";

function sameToken(value: string | null, secret: string) {
  const encoder = new TextEncoder();
  const a = encoder.encode(value ?? ""), b = encoder.encode(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function allowedEndpoint(endpoint: string) {
  try {
    const u = new URL(endpoint);
    const host = u.hostname;
    return u.protocol === "https:" && !u.username && !u.password && !u.port && !u.hash &&
      (host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
       host === "web.push.apple.com" || host.endsWith(".push.apple.com") ||
       host === "wns.windows.com" || host.endsWith(".wns.windows.com"));
  } catch { return false; }
}
type Item = {device_id: string; task_id: string; due_key: string; endpoint: string; p256dh: string; auth_key: string};
async function tag(row: Item) {
  const key = new TextEncoder().encode(row.task_id + "|" + row.due_key);
  const digest = await crypto.subtle.digest("SHA-256", key);
  return "task-" + Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const token = Deno.env.get("PUSH_CRON_SECRET"), url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const pub = Deno.env.get("PUSH_VAPID_PUBLIC_KEY"), priv = Deno.env.get("PUSH_VAPID_PRIVATE_KEY");
  const contact = Deno.env.get("PUSH_VAPID_SUBJECT");
  if (!token || token.length < 32 || !url || !service || !pub || !priv || !contact) {
    return new Response(null, { status: 503 });
  }
  if (!sameToken(req.headers.get("x-cron-secret"), token)) return new Response(null, { status: 401 });
  try { webpush.setVapidDetails(contact, pub, priv); }
  catch { return new Response(null, { status: 503 }); }
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.rpc("alsondos_claim_due_push");
  if (error) return Response.json({ error: "claim_failed" }, { status: 500 });
  const tasks = (data ?? []) as Item[];
  const stats = { claimed: tasks.length, deliveredToProvider: 0, removed: 0, unsupported: 0, failed: 0 };
  // Generic payload avoids revealing task titles on the lock screen.
  for (let i = 0; i < tasks.length; i += 15) {
    await Promise.all(tasks.slice(i, i + 15).map(async (row) => {
      if (!allowedEndpoint(row.endpoint)) { stats.unsupported++; return; }
      try {
        await webpush.sendNotification({
          endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth_key },
        }, JSON.stringify({ kind: "task-due", tag: await tag(row) }), { TTL: 300, urgency: "high", timeout: 3500 });
        stats.deliveredToProvider++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          const removed = await admin.from("alsondos_push_devices").delete().eq("id", row.device_id).eq("endpoint", row.endpoint);
          if (removed.error) stats.failed++; else stats.removed++;
        } else if (code === 429 || code === 503) {
          // Explicit transient response: permit a later cron attempt while the slot remains recent.
          await admin.from("alsondos_push_deliveries").delete().eq("device_id", row.device_id)
            .eq("task_id", row.task_id).eq("due_key", row.due_key);
          stats.failed++;
        } else { stats.failed++; }
      }
    }));
  }
  return Response.json(stats, { status: stats.failed ? 502 : 200 });
});
