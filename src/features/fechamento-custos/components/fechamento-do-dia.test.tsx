import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";

const chamadas = vi.hoisted(() => ({ rpc: [] as { fn: string; args: unknown }[], despesas: [] as { amount: number }[], dias: [] as { date: string; total_profit: number; total_debt: number }[], estados: {} as Record<string, unknown> }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(), rpc: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock("@/shared/api", () => {
  const cadeia = (tabela: string) => {
    const q = { select: () => q, eq: () => q, gte: () => q, order: () => q,
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: tabela === "personal_expenses" ? chamadas.despesas : chamadas.dias, error: null }).then(ok) };
    return q;
  };
  return {
    supabase: {
      from: (t: string) => cadeia(t),
      rpc: (fn: string, args: { p_dia?: string }) => {
        chamadas.rpc.push({ fn, args });
        if (fn === "fechamento_custos_do_dia") return Promise.resolve({ data: chamadas.estados[args.p_dia ?? ""] ?? null, error: null });
        return Promise.resolve({ data: null, error: null });
      },
    },
    createQueryKeys: (f: string) => ({ all: [f], list: (x: unknown) => [f, "list", x] }),
  };
});

import type { FechamentoCustos } from "../api/fechamento-custos-schema";
import { cobertoNaPrevia, semRespostas } from "../lib/previa";
import { FechamentoDoDia } from "./fechamento-do-dia";
import { CompletarCustos } from "./completar-custos";

const base: FechamentoCustos = {
  dia: "2026-12-04", cmv_vendas: 120, cmv_fechamento: 0, vendas_sem_produto: { n: 0, valor: 0 }, vendas_produto_sem_custo: 0,
  precisa_perguntar: false, tem_carga: false, custo_manual: null, gasto_mercadoria: null, total: 120,
  metodo: null, todos_informados: false, coberto: true, selo: "calculado", itens: [],
};
const semCusto: FechamentoCustos = {
  ...base, cmv_vendas: 40, total: 40, vendas_sem_produto: { n: 10, valor: 200 }, precisa_perguntar: true, tem_carga: true, coberto: false, selo: "incompleto",
  itens: [{ product_id: "p1", nome: "Batida", levou: 30, vendidas_com_produto: 10, custo_unitario: 4, origem_custo: "manual", confirmado: null }],
};

const envolver = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

beforeEach(() => { chamadas.rpc = []; chamadas.despesas = []; chamadas.dias = []; chamadas.estados = {}; });

describe("cobertoNaPrevia: an unknown cost is never zero", () => {
  it("covered when nothing is missing, not covered until the Carga is answered", () => {
    expect(cobertoNaPrevia(base, semRespostas())).toBe(true);
    expect(cobertoNaPrevia(semCusto, semRespostas())).toBe(false);
    expect(cobertoNaPrevia(semCusto, { ...semRespostas(), sobraram: { p1: 5 } })).toBe(true);
  });
  it("manual cost needs a value; merchandise bought needs a value", () => {
    const sem = { ...semCusto, tem_carga: false, itens: [] };
    expect(cobertoNaPrevia(sem, { ...semRespostas(), metodo: "custo_manual" })).toBe(false);
    expect(cobertoNaPrevia(sem, { ...semRespostas(), metodo: "custo_manual", valor: 80 })).toBe(true);
    expect(cobertoNaPrevia(sem, { ...semRespostas(), metodo: "gasto_mercadoria", valor: 0 })).toBe(false);
  });
});

describe("Fechamento do dia (end screen, released accounts)", () => {
  it("known costs: revenue, cost, expenses, profit and margin, without asking again", async () => {
    chamadas.despesas = [{ amount: 20 }, { amount: 10 }];
    render(<FechamentoDoDia e={base} userId="u1" faturamento={400} />, { wrapper: envolver() });
    expect(screen.getByText("Todas as vendas já têm custo")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Despesas (2)")).toBeInTheDocument());
    expect(screen.getByText(/R\$\s250,00/)).toBeInTheDocument(); // 400 − 120 − 30
    expect(screen.getByText("63%")).toBeInTheDocument();
  });

  it("unknown cost: no profit shown, never treated as zero", () => {
    render(<FechamentoDoDia e={semCusto} userId="u1" faturamento={400} />, { wrapper: envolver() });
    expect(screen.getByText("falta informar")).toBeInTheDocument();
    expect(screen.queryByText("Lucro")).toBeNull();
    expect(screen.getByText(/Lucro aparece quando o custo/)).toBeInTheDocument();
  });

  it("answering the Carga shows the profit; confirming saves once and cannot be repeated", async () => {
    render(<FechamentoDoDia e={semCusto} userId="u1" faturamento={400} />, { wrapper: envolver() });
    fireEvent.click(screen.getByRole("button", { name: "Não sobrou nenhuma" }));
    expect(screen.getByText("Lucro")).toBeInTheDocument(); // 30 sold: 10 by the sales + 20 × 4 = 80; cost 120
    const botao = screen.getByRole("button", { name: "Confirmar fechamento" });
    fireEvent.click(botao);
    await waitFor(() => expect(screen.getByRole("button", { name: /Fechamento confirmado/ })).toBeDisabled());
    fireEvent.click(screen.getByRole("button", { name: /Fechamento confirmado/ }));
    const salvos = chamadas.rpc.filter((c) => c.fn === "fechamento_custos_salvar");
    expect(salvos).toHaveLength(1);
    expect(salvos[0]!.args).toMatchObject({ p_dia: "2026-12-04", p_metodo: "quantidade", p_itens: [{ product_id: "p1", sobraram: 0, perdas: 0 }] });
  });

  it("all costs known and nothing answered: confirming writes nothing (the sales already carry the cost)", async () => {
    render(<FechamentoDoDia e={base} userId="u1" faturamento={400} />, { wrapper: envolver() });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar fechamento" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Fechamento confirmado/ })).toBeInTheDocument());
    expect(chamadas.rpc.filter((c) => c.fn === "fechamento_custos_salvar")).toHaveLength(0);
  });
});

describe("Completar custos (automatic closes and earlier days)", () => {
  it("lists only the days sold without a known cost", async () => {
    chamadas.dias = [{ date: "2026-12-03", total_profit: 300, total_debt: 0 }, { date: "2026-12-02", total_profit: 200, total_debt: 0 }, { date: "2026-12-01", total_profit: 0, total_debt: 0 }];
    chamadas.estados = { "2026-12-03": { ...semCusto, dia: "2026-12-03" }, "2026-12-02": { ...base, dia: "2026-12-02" } };
    render(<CompletarCustos userId="u1" open onOpenChange={() => {}} />, { wrapper: envolver() });
    await waitFor(() => expect(screen.getByText(/vendidos sem custo/)).toBeInTheDocument());
    expect(screen.getAllByText(/vendidos sem custo/)).toHaveLength(1);
    expect(chamadas.rpc.filter((c) => c.fn === "fechamento_custos_do_dia").map((c) => (c.args as { p_dia: string }).p_dia)).toEqual(["2026-12-03", "2026-12-02"]);
  });
  it("nothing pending: says so", async () => {
    render(<CompletarCustos userId="u1" open onOpenChange={() => {}} />, { wrapper: envolver() });
    await waitFor(() => expect(screen.getByText("Todos os dias dos últimos 31 já têm custo.")).toBeInTheDocument());
  });
});
