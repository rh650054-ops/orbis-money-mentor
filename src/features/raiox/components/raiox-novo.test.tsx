/* 06/12 novo Raio-X: the main sections render what the approved design asks for. */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import type { CatAnalise, Alerta } from "@/components/financas/analise/tipos";
import type { CategoriaRX } from "../types";
import { ParaOndeFoi } from "./para-onde-foi";
import { VantPercebeuRX, mensagemPercebeu } from "./vant-percebeu-rx";
import { PrecisaRevisao } from "./precisa-revisao";
import { Cabecalho } from "./cabecalho";

const cat = (categoria: string, rotulo: string, total: number): CategoriaRX => ({ categoria, rotulo, esfera: "pessoal", total, qtd: 1, pct: 0, anterior: 0 });
const teto = (categoria: string, normal: number) => ({ categoria, normal, tem_teto: true }) as unknown as CatAnalise;
const sp = (s: string | null | undefined) => (s ?? "").replace(/\s/g, " ");

describe("novo Raio-X", () => {
  const cats = [cat("compras_debito", "Compras no débito", 710.84), cat("mercadoria", "Mercadoria", 385), cat("pix_pessoas", "Pix para pessoas", 18),
    cat("app", "Transporte por app", 13), cat("onibus", "Ônibus / passagem", 5), cat("mercado", "Mercado", 900), cat("transferencia_propria", "Entre contas", 5000)];
  const refs = { compras_debito: teto("compras_debito", 1000), mercado: teto("mercado", 600), pix_pessoas: teto("pix_pessoas", 900) };

  it("Para onde foi: over the teto first, share of spending, teto use, 5 rows + ver todas, Tetos kept", () => {
    const onAbrir = vi.fn(), onTetos = vi.fn();
    render(<ParaOndeFoi cats={cats} refs={refs} onAbrir={onAbrir} onTetos={onTetos} />);
    const linhas = screen.getAllByRole("button", { name: /dos gastos/ });
    expect(linhas).toHaveLength(5);
    expect(sp(linhas[0]?.getAttribute("aria-label"))).toMatch(/^Mercado, R\$ 900/);
    expect(sp(screen.getByText(/Passou/).textContent)).toBe("Passou R$ 300 do teto de R$ 600");
    expect(sp(screen.getByText(/% do teto de R\$ 1\.000/).textContent)).toBe("71% do teto de R$ 1.000");
    expect(screen.getAllByText("Sem teto definido").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Entre contas/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Tetos/ })); expect(onTetos).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Ver todas as 6 categorias/ })).toBeTruthy();
    fireEvent.click(linhas[0]!); expect(onAbrir).toHaveBeenCalledWith(expect.objectContaining({ categoria: "mercado" }));
  });

  it("VANT Percebeu: short personal line by teto state, opens the analysis", () => {
    const a = { categoria: "compras_debito", rotulo: "Compras no débito", total: 710.84, esperado: 500 } as unknown as Alerta;
    expect(sp(mensagemPercebeu(a, true, 1000).texto)).toBe("Você ainda tem R$ 289,16 disponíveis dentro do teto mensal dessa categoria.");
    expect(mensagemPercebeu({ ...a, total: 1200 }, true, 1000).titulo).toBe("Compras no débito passou do teto");
    expect(sp(mensagemPercebeu(a, true).texto)).toBe("R$ 710,84 até hoje, quando o esperado era R$ 500.");
    const onVer = vi.fn();
    render(<VantPercebeuRX alertas={[a]} corrente tetoDe={() => 1000} onVer={onVer} />);
    fireEvent.click(screen.getByRole("button", { name: /Ver análise/ }));
    expect(onVer).toHaveBeenCalledWith("compras_debito");
  });

  it("Precisa de revisão: compact row with the count, opens the existing review", () => {
    const onRevisar = vi.fn();
    render(<PrecisaRevisao qtd={3} total={120} perguntas={0} onRevisar={onRevisar} onPerguntas={vi.fn()} />);
    expect(screen.getByText(/3 movimentações precisam de classificação/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Precisa de revisão/ }));
    expect(onRevisar).toHaveBeenCalled();
  });

  it("Cabeçalho: compact month selector steps through months, search kept", () => {
    const onMes = vi.fn(), onBuscar = vi.fn();
    render(<Cabecalho mes="2026-12-01" meses={["2026-10-01", "2026-11-01", "2026-12-01"]} onMes={onMes} onBuscar={onBuscar} />);
    expect(screen.getByText(/dezembro de 2026/i)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Próximo mês" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" })); expect(onMes).toHaveBeenCalledWith("2026-11-01");
    fireEvent.click(screen.getByRole("button", { name: /Buscar/ })); expect(onBuscar).toHaveBeenCalled();
  });
});
