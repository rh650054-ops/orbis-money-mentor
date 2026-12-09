/* 05/12/2026 15:25 (Rick): the estimate lets the seller follow the mission, never concludes it. */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { desafioSchema } from "../types";

const base = {
  id: "m1", alvo: 1000, inicio: "2026-12-01", fim: "2026-12-15", status: "ativo", dias_periodo: 15, dia_atual: 5,
  dias_trabalho: 10, dias_trabalhados: 3, custo_unid: 5, lucro_unid: 15, lucro: 75, vendas: 360, unidades: 18,
  hoje: { precisa: 100, unid_meta: 7, unid: 0, lucro: 0, trabalha: true, ritmo: "no_plano", atraso: 0 },
  dias: [], plano: [], calote_fonte: "app", analise: { produto_nome: "batida" },
};
let atual = desafioSchema.parse(base);
vi.mock("../api/use-objetivo-lucro", () => ({
  useDesafioAtualQuery: () => ({ data: atual }),
  useExcluirDesafioMutation: () => ({ mutate: vi.fn(), isPending: false }),
  // 09/12 (#465): the card cancels the mission instead of deleting it
  useCancelarDesafioMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../api/use-dia-missao", () => ({ useDiaMissaoQuery: () => ({ data: null, isLoading: false }) }));
import { DesafioCard } from "./desafio-card";

describe("missão com lucro estimado", () => {
  it("progress follows the estimate, said discreetly, with the real profit beside it", () => {
    atual = desafioSchema.parse({ ...base, lucro_status: "estimado", lucro_estimado: 270 });
    render(<DesafioCard />);
    expect(screen.getByText("27%")).toBeTruthy();
    expect(screen.getByText(/estimado · R\$\s?75,00 apurado/)).toBeTruthy();
    expect(screen.queryByText(/Missão cumprida/)).toBeNull();
  });

  it("the estimate reaching the target is never 'Missão cumprida'", () => {
    atual = desafioSchema.parse({ ...base, alvo: 250, lucro_status: "estimado", lucro_estimado: 270, meta_estimada_atingida: true });
    render(<DesafioCard />);
    expect(screen.getByText(/Pela estimativa você já chegou lá/)).toBeTruthy();
    expect(screen.queryByText(/Missão cumprida/)).toBeNull();
  });

  it("all costs real: the real profit, no estimate label", () => {
    atual = desafioSchema.parse({ ...base, lucro_status: "apurado" });
    render(<DesafioCard />);
    expect(screen.getByText("8%")).toBeTruthy();
    expect(screen.queryByText(/estimado ·/)).toBeNull();
  });
});
