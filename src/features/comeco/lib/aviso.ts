/* Real push notice for the test link, with the app closed (25/12/2026).
   Nothing secret lives in the repo or on the server: the phone creates its own key pair, signs the
   request, and /api/teste-aviso only waits a few seconds and hands it to Apple/Google. The notice
   text never leaves the phone: the service worker reads it from the cache. */
import { avisar } from "@/shared/lib/avisar";
import type { Aviso } from "./dias";

export type RespostaAviso = "liberado" | "negado" | "sem-suporte";
const CACHE = "vant-shell-v1"; // same cache name as public/sw.js, or its activate step would drop it
const GUARDADO = "/__teste-aviso.json";

interface Inscricao { endpoint: string; chave: string; privada: CryptoKey }
let inscricao: Inscricao | null = null;

const b64 = (dados: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(dados))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64Json = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)));

export const temSuporte = () =>
  typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;

async function inscrever(): Promise<Inscricao> {
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const publica = await crypto.subtle.exportKey("raw", par.publicKey);
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publica });
  return { endpoint: sub.endpoint, chave: b64(publica), privada: par.privateKey };
}

/** Must run inside a tap: the iPhone only shows the question from a user gesture. */
export async function pedirAviso(): Promise<RespostaAviso> {
  if (!temSuporte()) return "sem-suporte";
  const resposta = await Notification.requestPermission();
  if (resposta !== "granted") return "negado";
  // never leaves the person stuck on a disabled button if the phone does not answer
  const demorou = new Promise<null>((r) => setTimeout(() => r(null), 8000));
  inscricao = await Promise.race([inscrever(), demorou]);
  return inscricao ? "liberado" : "sem-suporte";
}

async function assinar(i: Inscricao): Promise<string> {
  const corpo = `${b64Json({ typ: "JWT", alg: "ES256" })}.${b64Json({
    aud: new URL(i.endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 3600,
    sub: "https://app.vantapp.com.br",
  })}`;
  const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, i.privada, new TextEncoder().encode(corpo));
  return `${corpo}.${b64(firma)}`;
}

/** Schedules the notice. False = could not schedule (the screen says so). */
export async function mandarAviso(aviso: Aviso, segundos: number): Promise<boolean> {
  try {
    if (!temSuporte() || Notification.permission !== "granted") return false;
    const i = inscricao ?? (inscricao = await inscrever());
    const cache = await caches.open(CACHE);
    await cache.put(GUARDADO, new Response(JSON.stringify(aviso), { headers: { "Content-Type": "application/json" } }));
    const jwt = await assinar(i);
    // The answer only comes after the notice is sent, so the screen does not wait for it.
    void fetch("/api/teste-aviso", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: i.endpoint, chave: i.chave, jwt, segundos }),
    }).catch((e: unknown) => avisar.silencioso("teste do começo: envio do aviso", e));
    return true;
  } catch (e) {
    avisar.silencioso("teste do começo: preparar o aviso", e);
    return false;
  }
}
