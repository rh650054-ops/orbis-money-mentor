// Signature that Apple, Google and Mozilla ask of whoever sends a web push (VAPID, RFC 8292).
export interface ChaveVapid { kty: string; crv: string; x: string; y: string; d: string }

const b64 = (dados: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(dados))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const json = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)));

/** The public half as the browsers expect it (uncompressed point), derived from the same key. */
export const publicaDe = (k: ChaveVapid) => b64(new Uint8Array([4, ...deB64(k.x), ...deB64(k.y)]));

export async function novaChave(): Promise<ChaveVapid> {
  const par = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const { kty, crv, x, y, d } = (await crypto.subtle.exportKey("jwk", par.privateKey)) as unknown as ChaveVapid;
  return { kty, crv, x, y, d };
}

export async function cabecalhoVapid(k: ChaveVapid, endpoint: string, agoraMs = Date.now()): Promise<string> {
  const chave = await crypto.subtle.importKey("jwk", { ...k, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const corpo = `${json({ typ: "JWT", alg: "ES256" })}.${json({ aud: new URL(endpoint).origin, exp: Math.floor(agoraMs / 1000) + 3600, sub: "https://app.vantapp.com.br" })}`;
  const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, chave, new TextEncoder().encode(corpo));
  return `vapid t=${corpo}.${b64(firma)}, k=${publicaDe(k)}`;
}

const SERVICOS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/];
export function destinoValido(endpoint: string): boolean {
  try { const u = new URL(endpoint); return u.protocol === "https:" && !u.port && SERVICOS.some((s) => s.test(u.hostname)); } catch { return false; }
}
