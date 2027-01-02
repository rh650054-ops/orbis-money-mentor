import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => import("@/test/supabase-falso"));
vi.mock("@/utils/syncDailySales", () => ({ syncLeaderboardRevenue: vi.fn(async () => undefined) }));
import { EU, mundo, mundoNovo } from "@/test/supabase-falso";
import { DinheiroPendente } from "./dinheiro-pendente";

const montar = (onSalvo = vi.fn()) => { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DinheiroPendente userId={EU} onSalvo={onSalvo} /></QueryClientProvider>); return onSalvo; };
const linha = () => mundo.atual.tabelas.daily_sales![0]!;

describe("the day left without the cash typed", () => {
  beforeEach(() => {
    mundo.atual = mundoNovo();
    mundo.atual.tabelas.daily_sales = [{ id: "d", user_id: EU, date: "2027-01-01", cash_sales: 0, pix_sales: 115, card_sales: 0, total_profit: 115, total_debt: 185, dinheiro_informado: null }];
    mundo.atual.funcoes.banco_entrou_do_dia = () => [{ tem_banco: true, pix: 115, maquininha: 0, total: 115, qtd: 1, status: "UPDATED", trava: true }];
    mundo.atual.funcoes.quick_dinheiro_pendente = () => (linha().dinheiro_informado == null ? [{ dia: "2027-01-01", vendeu: 300, aberto: 300 }] : []);
  });
  it("is asked once: the answer comes out of what was missing, sold stays 300", async () => {
    const onSalvo = montar();
    expect(await screen.findByText(/Quanto foi em dinheiro na sexta-feira/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "18500" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSalvo).toHaveBeenCalled());
    expect(linha()).toMatchObject({ cash_sales: 185, pix_sales: 115, total_debt: 0, dinheiro_informado: 185 });
    await waitFor(() => expect(screen.queryByText(/Quanto foi em dinheiro/)).not.toBeInTheDocument());
  });
  it("above what was sold cannot be saved", async () => {
    montar();
    fireEvent.change(await screen.findByRole("textbox"), { target: { value: "30100" } });
    expect(screen.getByRole("status")).toHaveTextContent("É mais do que você vendeu");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });
  it("database without the function (before the release), or nothing open: no card", async () => {
    delete mundo.atual.funcoes.quick_dinheiro_pendente;
    montar();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText(/Quanto foi em dinheiro/)).not.toBeInTheDocument();
  });
  it("no bank: asks the three, with what was marked in the app filled, and saves them", async () => {
    mundo.atual.funcoes.banco_entrou_do_dia = () => [];
    Object.assign(linha(), { pix_sales: 280, cash_sales: 20, total_profit: 300, total_debt: 0 });   // 250 from VANT Quick, 30 marked as Pix
    mundo.atual.funcoes.quick_dinheiro_pendente = () => (linha().dinheiro_informado == null ? [{ dia: "2027-01-01", vendeu: 300, aberto: 250 }] : []);
    const onSalvo = montar();
    expect(await screen.findByText(/Como você recebeu na sexta-feira/)).toBeInTheDocument();
    expect(screen.getByLabelText("Pix")).toHaveValue("30,00");
    expect(screen.getByText(/Falta dizer .*250,00/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Pix"), { target: { value: "18000" } });
    fireEvent.change(screen.getByLabelText("Dinheiro"), { target: { value: "12000" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSalvo).toHaveBeenCalled());
    expect(linha()).toMatchObject({ cash_sales: 120, pix_sales: 180, card_sales: 0, total_profit: 300, total_debt: 0, dinheiro_informado: 120 });
  });
  it("the bank dropped before reading that day: asks the three too", async () => {
    mundo.atual.bancos.forEach((b) => { b.lido = "2027-01-01T13:00:00Z"; });
    montar();
    expect(await screen.findByText(/Como você recebeu na sexta-feira/)).toBeInTheDocument();
  });
});
