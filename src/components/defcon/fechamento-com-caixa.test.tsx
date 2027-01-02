/* The closing with the two questions, on the REAL end screen: the cash first, then the box by flavour. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabase-falso"));
vi.mock("./DefconShareCarousel", () => ({ DefconShareCarousel: () => null }));

import { getBrazilDate } from "@/shared/lib/date-utils";
import { EU, mundo, mundoNovo } from "@/test/supabase-falso";
import { DefconEndScreen } from "./DefconEndScreen";

const salvar = vi.fn(async (_d: number, _c: number, _p: number) => undefined);
const sair = vi.fn();
const contou = vi.fn();
const item = (id: string, nome: string) => ({ product_id: id, variant_id: null, nome, levou: 10, vendidas: 2, preco: 20 });

function montar({ quick = true, caixa = true, banco = true }: { quick?: boolean; caixa?: boolean; banco?: boolean } = {}) {
  mundo.atual = mundoNovo();
  mundo.atual.tabelas.defcon_sales = [1, 2, 3, 4].map(() => ({ user_id: EU, amount: 20, method: quick ? "pix" : "dinheiro", forma_aberta: quick, late: false, created_at: new Date().toISOString(), block_index: 0 }));
  mundo.atual.tabelas.daily_sales = [{ id: "hoje", user_id: EU, date: getBrazilDate(), cash_sales: quick ? 0 : 80, pix_sales: quick ? 80 : 0, card_sales: 0, tip_sales: 0, total_debt: 0, dinheiro_informado: null }];
  mundo.atual.funcoes.banco_entrou_do_dia = () => (banco ? [{ tem_banco: true, banco: "Banco Azul", pix: 50, maquininha: 0, total: 50, qtd: 2, ultima_sync: new Date().toISOString(), status: "UPDATED", trava: true }] : []);
  let contagem: unknown = null;
  const estado = () => ({ dia: getBrazilDate(), lancadas: 4, contagem, itens: caixa ? [item("mara", "Maracujá"), item("mora", "Morango")] : [] });
  mundo.atual.funcoes.mercadoria_contagem_do_dia = estado;
  mundo.atual.funcoes.mercadoria_contagem_salvar = (a) => { contou(a); contagem = { itens: a.p_itens, motivo: a.p_motivo ?? null }; return estado(); };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>
      <DefconEndScreen phase="finished" totalSold={80} dailyGoal={100} totalBlocks={1} totalSalesCount={4} userId={EU} onSaveBreakdown={salvar} onExit={sair} />
    </MemoryRouter></QueryClientProvider>,
  );
}
const finalizar = () => fireEvent.click(screen.getByRole("button", { name: /finalizar/i }));
const caixaNaTela = () => screen.findByRole("region", { name: "Contagem da caixa" });

describe("closing: the cash and the box on one screen", () => {
  beforeEach(() => { salvar.mockClear(); sair.mockClear(); contou.mockClear(); localStorage.clear(); Element.prototype.scrollIntoView = vi.fn(); });

  it("asks 1 de 2 the cash and 2 de 2 the box, in this order; each answer is saved on its own", async () => {
    montar();
    const box = await caixaNaTela();
    const um = await screen.findByText("1 de 2 · Dinheiro"), dois = screen.getByText("2 de 2 · Caixa");
    expect(um.compareDocumentPosition(dois) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(within(box).getByRole("textbox", { name: "Voltaram Maracujá" }), { target: { value: "7" } });
    fireEvent.change(within(box).getByRole("textbox", { name: "Voltaram Morango" }), { target: { value: "9" } });
    fireEvent.click(within(box).getByRole("button", { name: "Dar baixa no estoque" }));
    expect(await within(box).findByText("Estoque certo")).toBeInTheDocument();
    expect(contou.mock.calls[0]![0].p_itens).toEqual([expect.objectContaining({ product_id: "mara", voltou: 7 }), expect.objectContaining({ product_id: "mora", voltou: 9 })]);
    expect(salvar).not.toHaveBeenCalled();   // the box never touches the money

    fireEvent.change(within(document.getElementById("passo-dinheiro")!).getByRole("textbox"), { target: { value: "3000" } });
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).toHaveBeenLastCalledWith(30, 0, 50);
  });

  it("the box not counted never holds the day: with the cash answered, it closes", async () => {
    montar();
    await caixaNaTela();
    fireEvent.click(await screen.findByRole("button", { name: "Não teve dinheiro" }));
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(contou).not.toHaveBeenCalled();
  });

  it("no VANT Quick sale: the cash field as always, and the box alone, with no number", async () => {
    montar({ quick: false, banco: false });
    await caixaNaTela();
    expect(screen.queryByText("Quanto você recebeu em dinheiro?")).toBeNull();
    expect(screen.queryByText(/de 2 ·/)).toBeNull();
  });

  it("no load in the morning: only the cash, with no number and no box", async () => {
    montar({ caixa: false });
    expect(await screen.findByText("Quanto você recebeu em dinheiro?")).toBeInTheDocument();
    expect(screen.queryByText(/de 2 ·/)).toBeNull();
    expect(screen.queryByRole("region", { name: "Contagem da caixa" })).toBeNull();
  });

  it("no bank: the first step is the three forms, then the box", async () => {
    montar({ banco: false });
    await caixaNaTela();
    expect(await screen.findByText("1 de 2 · Como recebeu")).toBeInTheDocument();
    expect(screen.getByText("2 de 2 · Caixa")).toBeInTheDocument();
  });
});
