let registration: Promise<ServiceWorkerRegistration> | undefined;
export function registerAppWorker(): Promise<ServiceWorkerRegistration> {
  if (typeof window === "undefined" || !window.isSecureContext || !("serviceWorker" in navigator)) {
    return Promise.reject(new Error("يحتاج التطبيق إلى HTTPS ومتصفح يدعم خدمة الأوفلاين."));
  }
  if (import.meta.env.DEV || window.self !== window.top) {
    return Promise.reject(new Error("اختبر من رابط النسخة المنشورة خارج إطار المعاينة."));
  }
  registration ??= navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
    .catch((err) => { registration = undefined; throw err; });
  return registration;
}
