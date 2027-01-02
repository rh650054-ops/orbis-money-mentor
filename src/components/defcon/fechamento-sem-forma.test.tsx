/* The closing of who sells by VANT Quick, with the REAL end screen over the in-memory database: the cash
   is asked, never guessed; a day launched only in the app stays as it was. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

function montar({ banco, vendas, dinheiroInformado = null, leitura }: { banco: number | null; vendas: Linha[]; dinheiroInformado?: number | null; leitura?: string }) {
  mundo.atual = mundoNovo();
  if (leitura) mundo.atual.bancos.forEach((b) => { b.lido = leitura; });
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
const campo = (nome: string) => screen.getByLabelText(nome);
const por = (nome: string, v: string) => fireEvent.change(campo(nome), { target: { value: v ? `${v}00` : "" } });
/** the row exists from the start; the bank answers a moment later */
const comBanco = () => screen.findByText("o que caiu no banco");
const finalizar = () => fireEvent.click(screen.getByRole("button", { name: /finalizar/i }));
const informado = () => mundo.atual.tabelas.daily_sales![0]!.dinheiro_informado;
const QUICK = [venda(150, true), venda(165, true), venda(17, false)];   // 332 sold

describe("closing with VANT Quick sales", () => {
  beforeEach(() => { salvar.mockClear(); sair.mockClear(); Element.prototype.scrollIntoView = vi.fn(); });

  it("with bank: Pix and card locked, the cash on the same row as always, marked until it is typed", async () => {
    montar({ banco: 115, vendas: QUICK });
    await comBanco();
    expect(screen.queryByLabelText("Pix")).toBeNull();
    expect(screen.queryByLabelText("Cartão")).toBeNull();
    expect(campo("Dinheiro")).toHaveValue("");
    await waitFor(() => expect(screen.getByText(/falta pôr/)).toBeInTheDocument());
    expect(screen.getByText(/Falta dizer .*217,00/)).toBeInTheDocument();
    por("Dinheiro", "217");
    expect(screen.queryByText(/falta pôr/)).toBeNull();
    expect(screen.getByText(/caiu tudo/)).toBeInTheDocument();
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).toHaveBeenLastCalledWith(217, 0, 115);
    expect(informado()).toBe(217);
  });

  it("with bank: less and more than what was launched only warn, no sale is invented", async () => {
    montar({ banco: 115, vendas: QUICK });
    await comBanco();
    por("Dinheiro", "200");
    expect(screen.getByText(/Falta cair .*17,00/)).toBeInTheDocument();
    por("Dinheiro", "240");
    expect(screen.getByRole("status")).toHaveTextContent(/Entrou .*23,00 a mais/);
    por("Dinheiro", "400");
    expect(screen.getByRole("status")).toHaveTextContent(/Passou .*68,00/);
    finalizar();
    expect(sair).not.toHaveBeenCalled();
    expect(salvar).not.toHaveBeenCalled();
    expect(mundo.atual.tabelas.defcon_sales).toHaveLength(3);
  });

  it("no answer: the first tap asks, 'Deixar pra depois' goes out and nothing is guessed", async () => {
    montar({ banco: 115, vendas: QUICK });
    await comBanco();
    expect(screen.queryByRole("button", { name: "Deixar pra depois" })).toBeNull();
    await waitFor(() => expect(screen.getByText(/falta pôr/)).toBeInTheDocument());
    finalizar();
    expect(sair).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Deixar pra depois" }));
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).not.toHaveBeenCalled();
    expect(informado()).toBeNull();
  });

  it("'Não teve dinheiro' is an answer: zero is saved", async () => {
    montar({ banco: 332, vendas: QUICK });
    await comBanco();
    await waitFor(() => expect(screen.getByText(/falta pôr/)).toBeInTheDocument());
    finalizar();
    fireEvent.click(screen.getByRole("button", { name: "Não teve dinheiro" }));
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(informado()).toBe(0);
  });

  it("without bank: Pix, card and cash are open, nothing is guessed as Pix, and it closes only when all is said", async () => {
    montar({ banco: null, vendas: [...QUICK, venda(10, false, "dinheiro")] });   // 342 sold, 27 with a form
    await waitFor(() => expect(campo("Pix")).toHaveValue("17,00"));   // only the Pix chosen in the app
    expect(campo("Dinheiro")).toHaveValue("10,00");
    expect(screen.getByText(/Falta dizer .*315,00/)).toBeInTheDocument();
    finalizar();
    expect(sair).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(/Falta dizer como você recebeu .*315,00/);
    por("Dinheiro", "210"); por("Cartão", "32");
    expect(screen.getByRole("status")).toHaveTextContent(/Falta dizer .*83,00/);
    por("Pix", "100");
    expect(screen.getByText(/caiu tudo/)).toBeInTheDocument();
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).toHaveBeenLastCalledWith(210, 32, 100);
    expect(informado()).toBe(210);
  });

  it("without bank: above what was sold is said and does not close", async () => {
    montar({ banco: null, vendas: QUICK });
    await waitFor(() => expect(campo("Pix")).toHaveValue("17,00"));
    por("Dinheiro", "400");
    expect(screen.getByText(/Passou .*85,00 do que você vendeu/)).toBeInTheDocument();
    finalizar();
    expect(sair).not.toHaveBeenCalled();
    expect(salvar).not.toHaveBeenCalled();
  });

  it("without bank: 'Deixar pra depois' saves nothing; 'Não me pagaram o resto' is an answer", async () => {
    montar({ banco: null, vendas: QUICK });
    await waitFor(() => expect(campo("Pix")).toHaveValue("17,00"));
    por("Dinheiro", "200");
    finalizar();
    fireEvent.click(screen.getByRole("button", { name: "Não me pagaram o resto" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ignorar" }));
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).toHaveBeenLastCalledWith(200, 0, 17);
  });

  it("bank connected but not read today: the fields open, never locked at zero", async () => {
    montar({ banco: 0, vendas: QUICK, leitura: "2026-12-20T12:00:00Z" });
    expect(await screen.findByText("Seu banco não foi lido hoje. Ponha o Pix e o cartão.")).toBeInTheDocument();
    expect(campo("Pix")).toBeEnabled();
    expect(screen.queryByText(/o que caiu no banco/)).not.toBeInTheDocument();
  });

  it("day launched only in the app: the cash chosen sale by sale comes filled, with no question", async () => {
    montar({ banco: null, vendas: [venda(60, false, "dinheiro"), venda(40, false)] });
    await waitFor(() => expect(screen.getByDisplayValue("60,00")).toBeInTheDocument());
    expect(screen.queryByText(/falta pôr|Falta dizer/)).toBeNull();
    finalizar();
    await waitFor(() => expect(sair).toHaveBeenCalled());
    expect(salvar).toHaveBeenLastCalledWith(60, 0, 40);
  });

  it("day already answered comes back filled", async () => {
    montar({ banco: 115, vendas: QUICK, dinheiroInformado: 217 });
    await comBanco();
    await waitFor(() => expect(campo("Dinheiro")).toHaveValue("217,00"));
    expect(screen.queryByText(/falta pôr/)).toBeNull();
  });
});
