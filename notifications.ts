import { activeWorker } from "./push-registration";
import type { Task } from "./types";

export function notificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermissionGranted(): boolean {
  return notificationSupported() && Notification.permission === "granted";
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!notificationSupported()) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  const result = await Notification.requestPermission();
  return result === "granted";
}

export async function showNotification(title: string, body: string): Promise<void> {
  if (!notificationPermissionGranted()) return;
  const registration = await activeWorker();
  await registration.showNotification(title, {
    body, icon: "/icons/icon-192.png", lang: "ar", dir: "rtl",
  });
}

export function dueTimeNow(now: Date): string {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function dueTaskIds(tasks: Task[], today: string, time: string): string[] {
  return tasks
    .filter((t) => t.status === "current" && t.dueDate === today && t.dueTime === time)
    .map((t) => t.id);
}

const notifiedTaskIds = new Set<string>();

export function filterUnnotified(ids: string[]): string[] {
  const fresh = ids.filter((id) => !notifiedTaskIds.has(id));
  for (const id of fresh) notifiedTaskIds.add(id);
  return fresh;
}

export interface NotificationTestResult {
  ok: boolean;
  detail: string;
}

export async function diagnoseNotificationPipeline(): Promise<NotificationTestResult> {
  const steps: string[] = [];

  if (!notificationSupported()) {
    return {
      ok: false,
      detail:
        "الخطوة 1 — فشل: هذا المتصفح لا يدعم Notification API. على الآيفون يجب تثبيت التطبيق على الشاشة الرئيسية أولاً ثم المحاولة من التطبيق المثبت (وليس من Safari العادي).",
    };
  }
  steps.push(`الخطوة 1 — Notification API مدعوم، الإذن الحالي: ${Notification.permission}`);

  if (Notification.permission === "denied") {
    return {
      ok: false,
      detail: `${steps.join(" | ")} | التشخيص: الإذن محجوب (denied) — فعّلي التنبيهات لهذا الموقع من إعدادات المتصفح يدوياً.`,
    };
  }
  if (Notification.permission !== "granted") {
    return {
      ok: false,
      detail: `${steps.join(" | ")} | التشخيص: الإذن غير ممنوح (default) — فعّلي زر التنبيهات ووافي على طلب الإذن، ثم أعيدي التجربة.`,
    };
  }
  steps.push("الخطوة 2 — الإذن ممنوح (granted).");

  try {
    const registration = await activeWorker();
    await registration.showNotification("إشعار تجريبي من السندس", {
      body: "هذا اختبار فوري على هذا الجهاز، وليس اختبار إرسال من الخادم.",
      icon: "/icons/icon-192.png", lang: "ar", dir: "rtl", tag: "alsondos-test",
    });
    return { ok: true, detail: "أُرسل الاختبار الفوري إلى النظام. للتأكد من تنبيه الخلفية، جدولي مهمة ثم أغلقي التطبيق مع بقاء الإنترنت." };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : "تعذّر عرض الإشعار التجريبي." };
  }
}

export async function sendTestNotification(): Promise<NotificationTestResult> {
  return diagnoseNotificationPipeline();
}
