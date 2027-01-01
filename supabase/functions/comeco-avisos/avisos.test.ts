// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { cabecalhoVapid, destinoValido, novaChave, publicaDe, type ChaveVapid } from "./vapid";

type Deps = { tokenCron: () => Promise<string | null>; chave: (nova?: ChaveVapid) => Promise<ChaveVapid | null>; pegar: () => Promise<{ user_id: string; endpoint: string }[]>; pegarVolta?: () => Promise<{ user_id: string; endpoint: string }[]>; morto: (u: string) => Promise<void>; enviar: typeof fetch };
let tratarAvisos: (req: Request, deps: Deps) => Promise<Response>;
let chave: ChaveVapid;
let verificar: CryptoKey;
const APPLE = "https://web.push.apple.com/abc";
const pedido = (token: string) => new Request("https://x.test/comeco-avisos", { method: "POST", headers: { "x-orbis-cron": token }, body: "{}" });
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  (globalThis as unknown as { Deno: unknown }).Deno = { env: { get: () => "x" }, serve: () => undefined };
  ({ tratarAvisos } = (await import("./index")) as unknown as { tratarAvisos: typeof tratarAvisos });
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  chave = (await crypto.subtle.exportKey("jwk", par.privateKey)) as unknown as ChaveVapid;
  verificar = par.publicKey;
});

describe("comeco-avisos", () => {
  it("signs for the right service and the signature checks", async () => {
    const [, t = "", k] = /^vapid t=(.+), k=(.+)$/.exec(await cabecalhoVapid(chave, APPLE, 0)) ?? [];
    const [h, c, f = ""] = t.split(".");
    expect(k).toBe(publicaDe(chave));
    expect(JSON.parse(new TextDecoder().decode(bytes(c ?? "")))).toMatchObject({ aud: "https://web.push.apple.com", exp: 3600 });
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, verificar, bytes(f), new TextEncoder().encode(`${h}.${c}`))).toBe(true);
  });
  it("only talks to the push services", () => {
    expect(destinoValido(APPLE)).toBe(true);
    expect(destinoValido("https://push.apple.com.evil.test/a")).toBe(false);
    expect(destinoValido("http://web.push.apple.com/a")).toBe(false);
  });
  it("refuses without the token, marks nobody without the key, drops a dead phone", async () => {
    const pegar = vi.fn(() => Promise.resolve([{ user_id: "a", endpoint: APPLE }, { user_id: "b", endpoint: `${APPLE}2` }]));
    const morto = vi.fn(() => Promise.resolve());
    const enviar = vi.fn((u: unknown) => Promise.resolve(new Response(null, { status: String(u).endsWith("2") ? 410 : 201 }))) as unknown as typeof fetch;
    const deps = { tokenCron: () => Promise.resolve("t"), chave: () => Promise.resolve(chave), pegar, morto, enviar };
    expect((await tratarAvisos(pedido("errado"), deps)).status).toBe(401);
    await tratarAvisos(pedido("t"), { ...deps, chave: () => Promise.resolve(null) });
    expect(pegar).not.toHaveBeenCalled();
    expect(await (await tratarAvisos(pedido("t"), deps)).json()).toEqual({ ok: true, chamar: 2, enviados: 1, desligados: 1, falhas: 0 });
    expect(morto).toHaveBeenCalledWith("b");
  });
  it("also calls who stopped selling, and a failure there does not hold the others", async () => {
    const enviar = vi.fn(() => Promise.resolve(new Response(null, { status: 201 }))) as unknown as typeof fetch;
    const deps = { tokenCron: () => Promise.resolve("t"), chave: () => Promise.resolve(chave), pegar: () => Promise.resolve([{ user_id: "a", endpoint: APPLE }]), morto: vi.fn(), enviar };
    expect(await (await tratarAvisos(pedido("t"), { ...deps, pegarVolta: () => Promise.resolve([{ user_id: "b", endpoint: `${APPLE}3` }]) })).json()).toMatchObject({ enviados: 2 });
    expect(await (await tratarAvisos(pedido("t"), { ...deps, pegarVolta: () => Promise.reject(new Error("sem função")) })).json()).toMatchObject({ enviados: 1 });
  });
  it("makes the key once, on the first round, and signs with the one the database kept", async () => {
    const guardar = vi.fn((nova?: ChaveVapid) => Promise.resolve(nova ? chave : null));
    const enviar = vi.fn((_u: unknown, _o?: RequestInit) => Promise.resolve(new Response(null, { status: 201 })));
    await tratarAvisos(pedido("t"), { tokenCron: () => Promise.resolve("t"), chave: guardar, pegar: () => Promise.resolve([{ user_id: "a", endpoint: APPLE }]), morto: vi.fn(), enviar: enviar as unknown as typeof fetch });
    expect(guardar).toHaveBeenCalledTimes(2);
    expect(guardar.mock.calls[1]?.[0]).toMatchObject({ kty: "EC", crv: "P-256" });
    const cabecalhos = enviar.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(cabecalhos.Authorization).toContain(`k=${publicaDe(chave)}`);
  });
  it("the key it makes signs", async () => {
    expect(await cabecalhoVapid(await novaChave(), APPLE, 0)).toMatch(/^vapid t=.+, k=.+$/);
  });
});
