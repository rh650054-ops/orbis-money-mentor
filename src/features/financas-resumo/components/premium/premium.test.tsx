import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(), rpc: vi.fn(), functions: { invoke: vi.fn() }, auth: { getSession: vi.fn() } } }));

import { somarMovimento } from "../../api/use-movimento-hoje";
import { mesBlindado } from "../../lib/mes-blindado";
import { primeiroNome, saudacao } from "../../lib/saudacao";
import { MesBlindadoResumo, type MesBlindadoResumoProps } from "./mes-blindado-resumo";
import { MovimentoHojeCard } from "./movimento-hoje";
import { TopoResumo } from "./topo-resumo";
import { frasePercebeu, VantPercebeuResumo } from "./vant-percebeu-resumo";

describe("saudação", () => {
  it("follows the Início rules", () => {
    expect(saudacao(new Date("2026-12-04T12:00:00Z"))).toBe("Bom dia"); // 09:00 BRT
    expect(saudacao(new Date("2026-12-04T18:00:00Z"))).toBe("Boa tarde");
    expect(saudacao(new Date("2026-12-04T23:30:00Z"))).toBe("Boa noite");
    expect(primeiroNome("joão da silva")).toBe("João");
    expect(primeiroNome("JP")).toBe("JP");
    expect(primeiroNome(null)).toBe("");
  });
  it("header without a photo shows the initial", () => {
    render(<TopoResumo nome="joão silva" foto={null} agora={new Date("2026-12-04T18:00:00Z")} />);
    expect(screen.getByRole("heading", { name: "Olá, João" })).toBeInTheDocument();
    expect(screen.getByText("Boa tarde!")).toBeInTheDocument();
  });
});

describe("movimento de hoje", () => {
  it("only counts lines that count: own transfers and itemised invoices stay out", () => {
    const m = somarMovimento([
      { valor: 1000, tipo: "entrada", conta: true },
      { valor: 420, tipo: "entrada", conta: true },
      { valor: 500, tipo: "entrada", conta: false }, // transfer from his other account
      { valor: -556.9, tipo: "saida", conta: true },
      { valor: -500, tipo: "saida", conta: false }, // the same transfer going out
    ]);
    expect(m).toEqual({ entradas: 1420, saidas: 556.9, qtd: 3 });
  });
  const base = { carregando: false, erro: false, entradas: 1420, saidas: 556.9, qtd: 3, oculto: false, parcial: false };
  it("shows both sides", () => {
    render(<MovimentoHojeCard {...base} />);
    expect(screen.getByText("Entradas hoje")).toBeInTheDocument();
    expect(screen.getByText(/1\.420/)).toBeInTheDocument();
    expect(screen.getByText(/556,90/)).toBeInTheDocument();
  });
  it("hides values", () => {
    render(<MovimentoHojeCard {...base} oculto />);
    expect(screen.queryByText(/1\.420/)).toBeNull();
    expect(screen.getAllByText("R$ •••••")).toHaveLength(2);
  });
  it("no movement, error and partial states", () => {
    const { rerender } = render(<MovimentoHojeCard {...base} entradas={0} saidas={0} qtd={0} />);
    expect(screen.getByText(/Nenhuma movimentação no banco hoje/)).toBeInTheDocument();
    rerender(<MovimentoHojeCard {...base} parcial />);
    expect(screen.getByText(/pode faltar banco sem leitura recente/)).toBeInTheDocument();
    rerender(<MovimentoHojeCard {...base} erro />);
    expect(screen.getByText("Movimento de hoje indisponível agora.")).toBeInTheDocument();
  });
});

describe("Mês Blindado", () => {
  it("uses the Planejar formula: paid bills out, savings capped per bill", () => {
    const m = mesBlindado([
      { amount: 1000, saved_amount: 400 },
      { amount: 200, saved_amount: 900 }, // over-saved: counts 200
      { amount: 500, saved_amount: 500, paid: true }, // paid: out
    ]);
    expect(m).toMatchObject({ custo: 1200, protegido: 600, falta: 600, pct: 50, blindado: false, contas: 2 });
    expect(mesBlindado([{ amount: 300, saved_amount: 300 }]).blindado).toBe(true);
    expect(mesBlindado([]).blindado).toBe(false);
  });

  const props = (o: Partial<MesBlindadoResumoProps> = {}): MesBlindadoResumoProps => ({
    mes: mesBlindado([{ amount: 1000, saved_amount: 400 }]), oculto: false, carregando: false, temPlanejamento: true,
    diaFechado: false, diaDeTrabalho: true, restante: 85, contas: 60, objetivos: 25, guardouHoje: 0, sequencia: 0,
    pctDoLucro: 12, podeDesfazer: false, onGuardei: vi.fn(), onDesfazer: vi.fn(), onPlanejar: vi.fn(), onProgresso: vi.fn(), ...o,
  });

  it("today's amount is 'a guardar', never 'guardou', and all actions work", () => {
    const p = props();
    render(<MesBlindadoResumo {...p} />);
    expect(screen.getByText("A guardar hoje")).toBeInTheDocument();
    expect(screen.queryByText(/Guardou/)).toBeNull();
    expect(screen.getByText("40%")).toBeInTheDocument();
    // 05/12 refino: compact — "guardado X de Y" once, no repeated "falta no mês" / "% do lucro"
    expect(screen.getByText(/Guardado/).textContent?.replace(/\s/g, " ")).toBe("Guardado R$ 400 de R$ 1.000");
    expect(screen.queryByText(/Falta no mês/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Guardar R\$\s85/ }));
    fireEvent.click(screen.getByRole("button", { name: "Planejamento" }));
    fireEvent.click(screen.getByRole("button", { name: "Progresso" }));
    expect(p.onGuardei).toHaveBeenCalled(); expect(p.onPlanejar).toHaveBeenCalled(); expect(p.onProgresso).toHaveBeenCalled();
  });

  it("hidden values mask every amount but keep the percentage", () => {
    render(<MesBlindadoResumo {...props({ oculto: true, guardouHoje: 10 })} />);
    expect(screen.queryByText(/R\$ 85/)).toBeNull();
    expect(screen.queryByText(/R\$ 400/)).toBeNull();
    expect(screen.getByText("40%")).toBeInTheDocument();
  });

  it("closed day, complete month, not configured and loading", () => {
    const { rerender } = render(<MesBlindadoResumo {...props({ diaFechado: true, guardouHoje: 85 })} />);
    expect(screen.getByText(/Guardou R\$ 85 hoje/)).toBeInTheDocument();
    expect(screen.queryByText("A guardar hoje")).toBeNull();
    rerender(<MesBlindadoResumo {...props({ mes: mesBlindado([{ amount: 300, saved_amount: 300 }]) })} />);
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.queryByText(/Falta no mês/)).toBeNull();
    rerender(<MesBlindadoResumo {...props({ temPlanejamento: false })} />);
    expect(screen.getByRole("button", { name: "Configurar planejamento" })).toBeInTheDocument();
    rerender(<MesBlindadoResumo {...props({ carregando: true })} />);
    expect(screen.getByLabelText("Mês Blindado")).toHaveAttribute("aria-busy", "true");
  });
});

describe("VANT percebeu", () => {
  it("same sentences as the Raio-X card", () => {
    expect(frasePercebeu({ rotulo: "Mercado", total: 900, esperado: 600 }, true, undefined, false).titulo).toBe("Mercado está acima do seu normal");
    expect(frasePercebeu({ rotulo: "Mercado", total: 900, esperado: 600 }, true, 800, false).titulo).toBe("Mercado passou do teto");
    expect(frasePercebeu({ rotulo: "Mercado", total: 400, esperado: 600 }, true, 800, false).titulo).toBe("Mercado já usou 50% do teto");
    expect(frasePercebeu({ rotulo: "Mercado", total: 900, esperado: 600 }, true, undefined, true).linha).not.toMatch(/900/);
  });
  it("opens the Raio-X", () => {
    const onVer = vi.fn();
    render(<VantPercebeuResumo alerta={{ rotulo: "Mercado", total: 900, esperado: 600 }} oculto={false} onVer={onVer} />);
    fireEvent.click(screen.getByRole("button", { name: /Vant percebeu/ }));
    expect(onVer).toHaveBeenCalled();
  });
});
