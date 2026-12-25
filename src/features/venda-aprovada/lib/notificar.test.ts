import { describe, expect, it, vi, afterEach } from "vitest";
import { notificar } from "./notificar";

const original = { hidden: Object.getOwnPropertyDescriptor(Document.prototype, "hidden") };
function fundo(oculto: boolean) { Object.defineProperty(document, "hidden", { configurable: true, get: () => oculto }); }

afterEach(() => {
  if (original.hidden) Object.defineProperty(document, "hidden", original.hidden);
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: undefined });
});

describe("notificar: phone notification with the VANT icon", () => {
  it("goes through the service worker with the VANT icon and badge", async () => {
    fundo(true);
    vi.stubGlobal("Notification", Object.assign(vi.fn(), { permission: "granted" }));
    const showNotification = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: Promise.resolve({ showNotification }) } });
    notificar("Venda aprovada!", "R$ 20,00 caiu no banco.");
    await new Promise((r) => setTimeout(r, 0));
    expect(showNotification).toHaveBeenCalledTimes(1);
    const [titulo, op] = showNotification.mock.calls[0] as [string, NotificationOptions];
    expect(titulo).toBe("Venda aprovada!");
    expect(op).toMatchObject({ body: "R$ 20,00 caiu no banco.", icon: "/vant-icon-192.png", badge: "/vant-icon-192.png" });
  });

  it("without a service worker, uses the plain notification, also with the icon", () => {
    fundo(true);
    const N = Object.assign(vi.fn(), { permission: "granted" });
    vi.stubGlobal("Notification", N);
    notificar("Venda aprovada!", "x");
    expect(N).toHaveBeenCalledWith("Venda aprovada!", expect.objectContaining({ icon: "/vant-icon-192.png" }));
  });

  it("app on screen or permission not given: no phone notification (the toast is enough)", () => {
    const N = Object.assign(vi.fn(), { permission: "granted" });
    vi.stubGlobal("Notification", N);
    fundo(false);
    notificar("a", "b");
    fundo(true);
    N.permission = "denied";
    notificar("a", "b");
    expect(N).not.toHaveBeenCalled();
  });
});
