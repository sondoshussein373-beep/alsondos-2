import { registerAppWorker } from "../register-sw";
import { getSupabase } from "./supabase";

const FLAG = "alsondos-web-push-account";
const VAPID = import.meta.env["VITE_PUSH_PUBLIC_KEY"] as string | undefined;

export function backgroundPushConfigured() { return Boolean(VAPID); }
export function backgroundPushEnabled(userId?: string) {
  if (!VAPID || !userId || typeof localStorage === "undefined" ||
      typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  try { return localStorage.getItem(FLAG) === userId; } catch { return false; }
}
function decodeKey(key: string): ArrayBuffer {
  const value = atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "="));
  return Uint8Array.from(value, c => c.charCodeAt(0)).buffer;
}
export async function activeWorker() {
  const registration = await navigator.serviceWorker?.getRegistration("/") ?? await registerAppWorker();
  if (registration.active) return registration;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("لم تكتمل تهيئة التطبيق. أغلقيه وافتحيه من الرابط المنشور ثم حاولي مجددًا.")), 9000);
      }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}

export async function enableDevicePush(userId: string) {
  const client = getSupabase();
  if (!client || !VAPID || !("PushManager" in window)) {
    throw new Error("تنبيه الخلفية غير مهيأ في هذه النسخة أو غير مدعوم في هذا المتصفح.");
  }
  const registration = await activeWorker();
  const key = decodeKey(VAPID);
  let sub = await registration.pushManager.getSubscription();
  if (sub) {
    const previousKey = sub.options.applicationServerKey;
    if (previousKey && Array.from(new Uint8Array(previousKey)).join(",") !== Array.from(new Uint8Array(key)).join(",")) {
      await disableDevicePush(userId);
      sub = null;
    }
  }
  sub ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const p = sub.toJSON();
  const p256dh = p.keys?.["p256dh"], auth = p.keys?.["auth"];
  if (!p.endpoint || !p256dh || !auth) throw new Error("اشتراك التنبيه غير كامل.");
  const { error } = await client.from("alsondos_push_devices").upsert({
    user_id: userId, endpoint: p.endpoint, p256dh, auth_key: auth,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  }, { onConflict: "endpoint" });
  if (error) throw new Error("تعذّر ربط الجهاز بخادم التنبيهات. تحقّقي من إعداد النسخة التجريبية.");
  localStorage.setItem(FLAG, userId);
}

export async function disableDevicePush(userId?: string) {
  if (!VAPID || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const sub = await registration?.pushManager?.getSubscription();
  if (sub) {
    const stopped = await sub.unsubscribe();
    if (!stopped && await registration?.pushManager.getSubscription()) {
      throw new Error("تعذّر إلغاء اشتراك هذا الجهاز.");
    }
    if (userId && navigator.onLine) {
      // The browser endpoint has already been revoked; a stale row cannot deliver.
      await getSupabase()?.from("alsondos_push_devices").delete()
        .eq("user_id", userId).eq("endpoint", sub.endpoint);
    }
  }
  localStorage.removeItem(FLAG);
}
