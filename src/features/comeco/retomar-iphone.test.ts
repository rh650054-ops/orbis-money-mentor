/* iPhone: back to the step where the start stopped, by the date of the account and never by the server's switch. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const c = vi.hoisted(() => ({ criada: "2026-12-29T12:00:00Z", resumo: null as unknown, chamadas: [] as string[] }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getSession: () => Promise.resolve({ data: { session: { user: { created_at: c.criada } } } }) },
  rpc: (fn: string) => { c.chamadas.push(fn); return Promise.resolve({ data: c.resumo, error: null }); },
} }));
import { deveVoltarAoComeco, marcarComecoTerminado } from "./lib/retomar.ios";

const parado = { onboarding_completed: false, onboarding_step: 2 };
const vendeu = { hoje: "2026-12-30", fim: null, assinante: false, dias_vendidos: 1, vendido: 50, vendido_hoje: 0, gasto: 0, gasto_hoje: 0, vendas: 1, no_pix: 0, abordagens_hoje: 0, lugar: null, horas: [], pode_dia_extra: false };

describe("iPhone: voltar pro passo onde parou", () => {
  beforeEach(() => { localStorage.clear(); c.criada = "2026-12-29T12:00:00Z"; c.resumo = null; c.chamadas = []; });

  it("conta nova volta, mesmo com o servidor desligado, e nem pergunta pela chave", async () => {
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(true);
    expect(c.chamadas).toEqual(["comeco_resumo"]);
  });

  it("conta antiga, quem já vende, quem terminou ou pulou e outra tela: fica onde está", async () => {
    c.criada = "2026-11-01T12:00:00Z";
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(false);
    c.criada = "2026-12-29T12:00:00Z"; c.resumo = vendeu;
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(false);
    c.resumo = null;
    expect(await deveVoltarAoComeco("u", "/ranking", parado)).toBe(false);
    expect(await deveVoltarAoComeco("u", "/", { onboarding_completed: true, onboarding_step: 6 })).toBe(false);
    marcarComecoTerminado("u");
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(false);
  });
});
