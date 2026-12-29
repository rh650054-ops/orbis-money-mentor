/* Closed in the middle of the start: who goes back to it, to which step, and who is left alone. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOndeParou } from "./api/use-comeco";
import { deveVoltarAoComeco, marcarComecoTerminado } from "./lib/retomar";

const bd = vi.hoisted(() => ({ perfil: {} as Record<string, unknown>, produto: null as unknown, estado: null as unknown, vendidos: 0, rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = (linha: () => unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "limit"]) q[m] = () => q;
    q.maybeSingle = () => Promise.resolve({ data: linha(), error: null });
    return q;
  };
  return { supabase: { from: (t: string) => consulta(() => (t === "profiles" ? bd.perfil : t === "products" ? bd.produto : null)), rpc: (...a: unknown[]) => bd.rpc(...a) } };
});

const conta = { pode_marcar: true, novo: true, hoje: "2026-12-29", cadastro: "2026-12-29", fim: "2027-01-01", chave: null, combinado: null };
const resumo = { hoje: "2026-12-29", fim: "2027-01-01", assinante: false, dias_vendidos: 0, vendido: 0, vendido_hoje: 0, gasto: 0, gasto_hoje: 0, vendas: 0, no_pix: 0,
  abordagens_hoje: 0, lugar: null, horas: [], pode_dia_extra: false };
const parado = { onboarding_completed: false, onboarding_step: 2 };

describe("começo: voltar pro passo onde parou", () => {
  beforeEach(() => { localStorage.clear(); bd.estado = conta; bd.vendidos = 0; bd.rpc.mockReset(); bd.rpc.mockImplementation((fn: string) => Promise.resolve({ data: fn === "comeco_resumo" ? { ...resumo, dias_vendidos: bd.vendidos } : bd.estado, error: null })); });
  afterEach(() => { vi.useRealTimers(); });

  it("abriu o Início sem terminar: volta", async () => {
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(true);
  });

  it("já marcou o dia e fechou antes do treino: volta", async () => {
    bd.estado = { ...conta, pode_marcar: false, combinado: { dia: "2026-12-30", hora: 9, tem_aviso: false } };
    expect(await deveVoltarAoComeco("u", "/", { ...parado, onboarding_step: 4 })).toBe(true);
  });

  it.each([
    ["terminou ou pulou", "/", { onboarding_completed: true, onboarding_step: 6 }],
    ["abriu por uma notificação ou outra tela", "/daily-goals", parado],
    ["nunca começou", "/", { onboarding_completed: false, onboarding_step: 0 }],
    ["perfil não carregou", "/", null],
  ])("%s: nem pergunta ao servidor", async (_n, rota, perfil) => {
    expect(await deveVoltarAoComeco("u", rota, perfil)).toBe(false);
    expect(bd.rpc).not.toHaveBeenCalled();
  });

  it("conta antiga ou assinante: fica no Início", async () => {
    bd.estado = { ...conta, novo: false, pode_marcar: false };
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(false);
    bd.estado = { ...conta, pode_marcar: false };
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(false);
  });

  it("já vende (começou pelo app da loja): fica no Início", async () => {
    bd.vendidos = 1;
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(false);
  });

  it("terminou sem internet neste celular: não fica indo e voltando", async () => {
    marcarComecoTerminado("u");
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(false);
  });

  it("servidor com erro ou sem resposta em 3 s: abre o Início", async () => {
    bd.rpc.mockImplementation(() => Promise.resolve({ data: null, error: { message: "x", code: "500" } }));
    expect(await deveVoltarAoComeco("u", "/", parado)).toBe(false);
    vi.useFakeTimers();
    bd.rpc.mockImplementation(() => new Promise(() => { /* never answers */ }));
    const r = deveVoltarAoComeco("u", "/", parado);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await r).toBe(false);
  });

  const onde = async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useOndeParou("u"), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider> });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    return result.current.data;
  };

  it.each([
    [1, 0, "produto"], [2, 0, "plano"], [3, 8000, "quando"], [5, 8000, "quando"],
    [3, 0, "plano"], // the plan was not saved: asks for it again
  ])("passo %i com meta %i volta em %s", async (onboarding_step, monthly_goal, passo) => {
    bd.perfil = { onboarding_step, monthly_goal, goal_hours: 8, weekly_work_days: 5 };
    bd.produto = { sale_price: 5 };
    expect(await onde()).toMatchObject({ passo, preco: passo === "produto" ? 10 : 5 });
  });

  it("leva a meta e os dias que já salvou", async () => {
    bd.perfil = { onboarding_step: 3, monthly_goal: 8000, goal_hours: 8, weekly_work_days: 5 };
    expect((await onde())?.plano).toMatchObject({ metaMensal: 8000, diasSemana: 5, diaria: 400 });
  });
});
