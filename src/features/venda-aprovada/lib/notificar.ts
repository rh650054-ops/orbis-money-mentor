import { ICONE_VANT_URL } from "./icone";

/** The phone's notification, with the VANT icon. Through the service worker first (Android
 *  Chrome refuses `new Notification` from a page), the plain API as a fallback. */
export function notificar(titulo: string, corpo: string) {
  try {
    if (typeof document === "undefined" || !document.hidden) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const opcoes: NotificationOptions = { body: corpo, icon: ICONE_VANT_URL, badge: ICONE_VANT_URL, tag: `venda-aprovada-${Date.now()}`, data: { kind: "info" } };
    const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
    if (sw?.ready) {
      void sw.ready.then((r) => r.showNotification(titulo, opcoes)).catch(() => {
        try { new Notification(titulo, opcoes); } catch { /* not available */ }
      });
      return;
    }
    new Notification(titulo, opcoes);
  } catch { /* notifications not available here */ }
}
