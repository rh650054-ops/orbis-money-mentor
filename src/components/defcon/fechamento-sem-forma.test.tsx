/* The closing of who sells by VANT Quick, with the REAL end screen over the in-memory database: the cash
   is asked, never guessed; a day launched only in the app stays as it was. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabase-falso"));
vi.mock("./DefconShareCarousel", () => ({ DefconShareCarousel: () => null }));

import { getBrazilDate } from "@/shared/lib/date-utils";
import { EU, mundo, mundoNovo, type Linha } from "@/test/supabase-falso";
import { DefconEndScreen } from "./DefconEndScreen";

const salvar = vi.fn(async (_d: number, _c: number, _p: number) => undefined);
const sair = vi.fn();
const venda = (amount: number, forma_aberta: boolean, method = "pix"): Linha => ({ user_id: EU, amount, method, forma_aberta, late: false, created_at: new Date().toISOString(), block_index: 0 });

function montar({ banco, vendas, dinheiroInformado = null }: { banco: number | null; vendas: Linha[]; dinheiroInformado?: number | null }) {
  mundo.atual = mundoNovo();
  const soma = (m: string) => vendas.filter((v) => v.method === m).reduce((t, v) => t + Number(v.amount), 0);
  const total = vendas.reduce((t, v) => t + Number(v.amount), 0);
  mundo.atual.tabelas.defcon_sales = vendas;
  mundo.atual.tabelas.daily_sales = [{ id: "hoje", user_id: EU, date: getBrazilDate(), cash_sales: soma("dinheiro"), pix_sales: soma("pix"), card_sales: 0, tip_sales: 0, total_debt: 0, dinheiro_informado: dinheiroInformado }];
  mundo.atual.funcoes.banco_entrou_do_dia = () => (banco == null ? [] : [{ tem_banco: true, banco: "Banco Azul", pix: banco, maquininha: 0, total: banco, qtd: 3, ultima_sync: new Date().toISOString(), status: "UPDATED", trava: true }]);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>
      <DefconEndScreen phase="finished" totalSold={total} dailyGoal={500} totalBlocks={3} totalSalesCount={vendas.length} userId={EU} onSaveBreakdown={salvar} onExit={sair} />
    </MemoryRouter></QueryClientProvider>,
  );
}
const passo = async () => (await screen.findByText("Quanto você recebeu em dinheiro?")).closest("#passo-dinheiro") as HTMLElement;
const digitar = (p: HTMLElement, v: string) => fireEvent.change(within(p).getByRole("textbox"), { target: { value: `${v}00` } });
const finalizar = () => fireEvent.click(screen.getByRole("button", { name: /finalizar/i }));
const informado = () => mundo.atual.tabelas.daily_sales![0]!.dinheiro_informado;
const QUICK = [venda(150, true), venda(165, true), venda(17, false)];   // 332 sold

describe("closing with VANT Quick sales", () => {
  beforeEach(() => { salvar.mockClear(); sair.mockClear(); Element.prototype.scrollIntoView = vi.fn(); });

  it("with bank: shows what fell, starts with no cash, and the cash typed is what is saved", async () => {
    montar({ banco: 115, vendas: QUICK });
    const p = await passo();
    expect(await screen.findByText(/o que caiu no banco/)).toBeInTheDocument();
    expect(within(p).getByRole("textbox")).toHaveValue("");
    digitar(p, "217");
    expect(within(p).getByRole("status")).toHaveTextContent(/Bateu: .*115,00 no Pix e .*217,00 em dinheiro/);
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).toHaveBeenLastCalledWith(217, 0, 115);
    expect(informado()).toBe(217);
  });

  it("with bank: less and more than what was launched only warn, no sale is invented", async () => {
    montar({ banco: 115, vendas: QUICK });
    const p = await passo();
    await screen.findByText(/o que caiu no banco/);
    digitar(p, "200");
    expect(within(p).getByRole("status")).toHaveTextContent(/Faltam .*17,00/);
    digitar(p, "240");
    expect(within(p).getByRole("status")).toHaveTextContent(/Sobram .*23,00/);
    digitar(p, "400");
    expect(within(p).getByRole("status")).toHaveTextContent(/Passou .*68,00/);
    finalizar();
    expect(sair).not.toHaveBeenCalled();
    expect(salvar).not.toHaveBeenCalled();
    expect(mundo.atual.tabelas.defcon_sales).toHaveLength(3);
  });

  it("no answer: the first tap asks, 'Deixar pra depois' goes out and nothing is guessed", async () => {
    montar({ banco: 115, vendas: QUICK });
    const p = await passo();
    finalizar();
    expect(sair).not.toHaveBeenCalled();
    fireEvent.click(within(p).getByRole("button", { name: "Deixar pra depois" }));
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).not.toHaveBeenCalled();
    expect(informado()).toBeNull();
  });

  it("'Não teve dinheiro' is an answer: zero is saved", async () => {
    montar({ banco: 332, vendas: QUICK });
    fireEvent.click(within(await passo()).getByRole("button", { name: "Não teve dinheiro" }));
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(informado()).toBe(0);
  });

  it("without bank: the rest becomes Pix, and touching the card is not an answer about the cash", async () => {
    montar({ banco: null, vendas: QUICK });
    const p = await passo();
    const cartao = screen.getByText("Cartão").closest("div")!.querySelector("input")!;
    fireEvent.change(cartao, { target: { value: "3200" } });
    finalizar();
    expect(sair).not.toHaveBeenCalled();
    digitar(p, "200");
    expect(within(p).getByRole("status")).toHaveTextContent(/200,00 em dinheiro e .*100,00 no Pix/);
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).toHaveBeenLastCalledWith(200, 32, 100);
    expect(informado()).toBe(200);
  });

  it("day launched only in the app: the cash chosen sale by sale comes filled, with no question", async () => {
    montar({ banco: null, vendas: [venda(60, false, "dinheiro"), venda(40, false)] });
    await waitFor(() => expect(screen.getByDisplayValue("60,00")).toBeInTheDocument());
    expect(screen.queryByText("Quanto você recebeu em dinheiro?")).not.toBeInTheDocument();
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).toHaveBeenLastCalledWith(60, 0, 40);
  });

  it("day already answered comes back filled", async () => {
    montar({ banco: 115, vendas: QUICK, dinheiroInformado: 217 });
    await waitFor(async () => expect(within(await passo()).getByRole("status")).toHaveTextContent(/Bateu/));
  });
});
