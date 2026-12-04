import { describe, expect, it } from "vitest";
import { decidir, esperaDoPedido, liberadoAte, pronto, resumoEscolha } from "./regras";
import { abrirPedido, gravarSessao, jornada, lerSessao } from "./sessao";

const ok = { disponivel: true, autorizacao: "aprovado" as const, apps: 3, categorias: 0, sites: 0, ativo: false };
const sit = (o: Partial<Parameters<typeof decidir>[0]>) => decidir({ fase: "running", carregando: false, estado: ok, ligado: true, emergencia: false, ...o });

describe("VANT Focus rules (Rick, 29/11 17:05)", () => {
  it("progressive unlock: 5 s, then 1 min, then 5 min (and 5 min after that)", () => {
    expect([1, 2, 3, 4, 9].map(esperaDoPedido)).toEqual([5, 60, 300, 300, 300]);
  });
  it("a new request starts its wait; an open one is never restarted by closing and reopening", () => {
    const a = abrirPedido({ pedidos: 0, esperaAte: null, emergencia: false }, 1000);
    expect(a).toEqual({ pedidos: 1, esperaAte: 6000, emergencia: false });
    expect(abrirPedido(a, 3000)).toBe(a);
    expect(abrirPedido({ ...a, esperaAte: null }, 10_000)).toMatchObject({ pedidos: 2, esperaAte: 70_000 });
  });
  it("ready = permission + something chosen", () => {
    expect(pronto(ok)).toBe(true);
    expect(pronto({ ...ok, apps: 0 })).toBe(false);
    expect(pronto({ ...ok, autorizacao: "negado" })).toBe(false);
    expect(pronto({ disponivel: false })).toBe(false);
  });
  it("DEFCON on → block; ended → release", () => {
    expect(sit({})).toBe("iniciar");
    expect(sit({ estado: { ...ok, ativo: true } })).toBeNull();
    for (const fase of ["finished", "abandoned", "idle"]) expect(sit({ fase, estado: { ...ok, ativo: true } })).toBe("encerrar");
    expect(sit({ fase: "break" })).toBe("iniciar");
  });
  it("the lunch pause frees the apps; the next block blocks again", () => {
    expect(sit({ fase: "lunch_pause", estado: { ...ok, ativo: true } })).toBe("encerrar");
    expect(sit({ fase: "running" })).toBe("iniciar");
  });
  it("switched off, emergency exit, nothing chosen, still loading or unavailable: never blocks", () => {
    expect(sit({ ligado: false })).toBeNull();
    expect(sit({ ligado: false, estado: { ...ok, ativo: true } })).toBe("encerrar");
    expect(sit({ emergencia: true })).toBeNull();
    expect(sit({ estado: { ...ok, apps: 0 } })).toBeNull();
    expect(sit({ carregando: true })).toBeNull();
    expect(sit({ estado: { disponivel: false } })).toBeNull();
  });
  it("temporary access and the summary of the choice", () => {
    expect(liberadoAte({ ...ok, liberadoAte: 2000 }, 1000)?.getTime()).toBe(2000);
    expect(liberadoAte({ ...ok, liberadoAte: 500 }, 1000)).toBeNull();
    expect(resumoEscolha({ ...ok, apps: 1, categorias: 2 })).toBe("1 app · 2 categorias");
  });
});

describe("the unlock count lasts the whole journey (Rick, 19:20)", () => {
  it("same account + DEFCON day = same count, lunch pause and a reopened app included; next day starts again", () => {
    localStorage.clear();
    const k = jornada("u1", "2026-11-29", "2026-11-29");
    gravarSessao(k, abrirPedido(lerSessao(k), 0));             // 1st request before lunch
    expect(jornada("u1", null, "2026-11-29")).toBe(k);          // session not synced yet: same journey
    expect(abrirPedido({ ...lerSessao(k), esperaAte: null }, 0).pedidos).toBe(2);  // after lunch: 2nd → 1 min
    expect(esperaDoPedido(2)).toBe(60);
    expect(lerSessao(jornada("u1", "2026-11-30", "2026-11-30")).pedidos).toBe(0);
    expect(jornada("u1", "2026-11-29", "2026-11-30")).toBe(k);  // past midnight in the same DEFCON: still that day
  });
});
