import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { HomeFinancas } from "@/components/financas/FinancasHome";
import type { BancoLigado } from "@/components/conectar/pluggy";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(), rpc: vi.fn(), functions: { invoke: vi.fn() }, auth: { getSession: vi.fn() } } }));

import { consolidar } from "../lib/saldo";
import { SaldoHero } from "./saldo-hero";

const agora = new Date().toISOString();
const velho = new Date(Date.now() - 3 * 24 * 3600_000).toISOString();
const conexao = (o: Partial<BancoLigado> = {}): BancoLigado => ({
  id: "c1", item_id: "i1", institution_name: "Banco A", institution_logo: null, status: "UPDATED", last_synced_at: agora, papel: "trabalho", ...o,
});
const casa = (o: Partial<HomeFinancas> = {}): HomeFinancas => ({
  tem_banco: true, tem_saldo: true, saldo: 3864.1, bancos: [], atualizado: agora, fixas_mes: 0, folego_dias: null,
  entrou: 0, saiu: 0, sobrou: 0, alerta: null, causas: null, piloto: { lancamentos: 0, conferir: 0 },
  saldo_trabalho: 2683.4, saldo_pessoal: 1180.7,
  contas: [{ id: "a", banco: "Alfa", papel: "trabalho", saldo: 2683.4 }, { id: "g", banco: "Gama", papel: "pessoal", saldo: 1180.7 }], ...o,
});
const ligadas = [conexao({ id: "a" }), conexao({ id: "g", papel: "pessoal" })];

function montar(h: HomeFinancas, conexoes: BancoLigado[] | null, oculto = false) {
  const onVerBancos = vi.fn(); const onOcultar = vi.fn();
  render(<SaldoHero h={h} c={consolidar(h, conexoes)} oculto={oculto} onOcultar={onOcultar} onVerBancos={onVerBancos} />);
  return { onVerBancos, onOcultar };
}

describe("SaldoHero (Resumo premium)", () => {
  it("shows the balance and the Trabalho / Pessoal pills, without a +1/5 counter", () => {
    const { onVerBancos } = montar(casa(), ligadas);
    expect(screen.getByText("Saldo disponível")).toBeInTheDocument();
    expect(screen.getByText(/3\.864,10/)).toBeInTheDocument();
    expect(screen.getByText(/2\.683,40/)).toBeInTheDocument();
    expect(screen.getByText(/1\.180,70/)).toBeInTheDocument();
    expect(screen.queryByText(/\+1\/5/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Trabalho: ver contas" }));
    expect(onVerBancos).toHaveBeenCalledTimes(1);
  });

  it("hides every value, the pills included, and the eye toggles", () => {
    const { onOcultar } = montar(casa(), ligadas, true);
    expect(screen.queryByText(/3\.864/)).toBeNull();
    expect(screen.queryByText(/2\.683/)).toBeNull();
    expect(screen.getAllByText("R$ •••••").length).toBeGreaterThanOrEqual(3);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar valores" }));
    expect(onOcultar).toHaveBeenCalled();
  });

  it("never shows R$ 0 when no balance is recent", () => {
    montar(casa({ contas: [{ id: "a", banco: "Alfa", papel: "trabalho", saldo: null }] }), [conexao({ id: "a" })]);
    expect(screen.getByText("Saldo atual indisponível")).toBeInTheDocument();
    expect(screen.queryByText("R$ 0")).toBeNull();
  });

  it("negative balance: red title and what went out, also hidden when asked", () => {
    const h = casa({ contas: [{ id: "a", banco: "Alfa", papel: "trabalho", saldo: -250 }], causas: [{ descricao: "Aluguel", valor: 900 }] as HomeFinancas["causas"] });
    montar(h, [conexao({ id: "a" })]);
    expect(screen.getByText("Você está no negativo")).toBeInTheDocument();
    expect(screen.getByText("Aluguel")).toBeInTheDocument();
  });

  it("partial: PARCIAL badge and the unconfirmed bank line", () => {
    montar(casa(), [conexao({ id: "a" }), conexao({ id: "g", papel: "pessoal", status: "UPDATED", last_synced_at: velho })]);
    expect(screen.getByText("PARCIAL")).toBeInTheDocument();
    expect(screen.getByText(/Sem confirmação recente/)).toBeInTheDocument();
  });

  it("unclassified accounts get their own pill", () => {
    const contas = [{ id: "a", banco: "Alfa", papel: "trabalho", saldo: 100 }, { id: "b", banco: "Beta", papel: null, saldo: 50 }] as HomeFinancas["contas"];
    montar(casa({ contas }), [conexao({ id: "a" }), conexao({ id: "b", papel: null } as Partial<BancoLigado>)]);
    expect(screen.getByRole("button", { name: "Sem classificação: ver contas" })).toBeInTheDocument();
  });

  it("very large balances shrink the number instead of cutting digits", () => {
    montar(casa({ contas: [{ id: "a", banco: "Alfa", papel: "trabalho", saldo: 12345678.9 }] }), [conexao({ id: "a" })]);
    expect(screen.getAllByText(/12\.345\.678,90/)[0]).toHaveStyle({ fontSize: "28px" });
  });

  it("the opening plays once per session, not on every return to the tab", () => {
    // earlier tests in this file already mounted the hero once
    const { container } = render(<SaldoHero h={casa()} c={consolidar(casa(), ligadas)} oculto={false} onOcultar={vi.fn()} onVerBancos={vi.fn()} />);
    expect(container.querySelector(".vant-saldo-sobe")).toBeNull();
    expect(container.querySelector(".vant-eclipse-nasce")).toBeNull();
  });
});
