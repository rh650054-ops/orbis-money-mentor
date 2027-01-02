import { fireEvent, render as desenha, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CorridaRanking } from "./components/corrida-ranking";
import { corridaDeExemplo } from "./lib/exemplo";
import { indiceDe, lugarEm, totalEm, vendasPraPassar, vizinho } from "./lib/movimento";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));
const render = (tela: ReactElement) => desenha(<MemoryRouter>{tela}</MemoryRouter>);

describe("corrida do ranking: a conta do movimento", () => {
  it.each([[156, 130], [130, 137], [2, 1], [9, 5]])("de %i até %i: nunca volta, passa por todos e chega", (antes, depois) => {
    const lugares: number[] = [];
    let anterior = antes;
    for (let ms = 0; ms < 8000; ms += 16) {
      const { o, fim } = lugarEm(ms, antes, depois);
      expect(depois < antes ? o <= anterior + 1e-9 : o >= anterior - 1e-9).toBe(true);
      anterior = o;
      if (!lugares.includes(Math.round(o))) lugares.push(Math.round(o));
      if (fim) break;
    }
    expect(anterior).toBe(depois);
    expect(lugares.at(-1)).toBe(depois);
  });

  it("no mesmo lugar não há corrida", () => expect(lugarEm(0, 12, 12)).toEqual({ o: 12, fim: true }));

  it("parado, ninguém ocupa o lugar da pessoa nem repete lugar", () => {
    for (const o of [130, 156]) {
      const lugares = Array.from({ length: 10 }, (_, i) => vizinho(o - 5 + i, o));
      expect(lugares.some((v) => v.lugar === o || v.d === 0)).toBe(false);
      expect(new Set(lugares.map((v) => v.lugar)).size).toBe(10);
      expect(lugares.every((v) => v.d === v.lugar - o)).toBe(true);
    }
  });

  it("quem está uma posição atrás hoje é o primeiro que ficou pra trás", () => {
    expect(indiceDe(131, 130)).toBe(130);
    expect(indiceDe(129, 130)).toBe(129);
  });

  it("empatar não passa: precisa de uma venda a mais", () => {
    expect(vendasPraPassar(10, 10)).toBe(2);
    expect(vendasPraPassar(6.75, 10)).toBe(1);
    expect(vendasPraPassar(0, 10)).toBe(1);
  });
});

describe("corrida do ranking: o dinheiro acompanha o lugar", () => {
  // Rick, 29/12: "Você" showed R$ 125 on the 138th place, below people with R$ 101 and R$ 110
  it.each([[170, 0], [170, 60], [6, 0], [135, 125]])("vendeu %i no mês, %i antes de hoje: nunca fica acima de quem tem mais nem abaixo de quem tem menos", (vendido, antesDeHoje) => {
    const c = corridaDeExemplo(vendido);
    const totais = new Map(c.pessoas.map((p) => [indiceDe(p.lugar, c.depois), p.total]));
    let anterior = 0;
    for (let ms = 0; ms < 8000; ms += 16) {
      const { o, fim } = lugarEm(ms, c.antes, c.depois);
      const meu = totalEm(o, c.antes, c.depois, antesDeHoje, c.total, totais);
      expect(meu).toBeGreaterThanOrEqual(anterior - 1e-9);
      anterior = meu;
      for (const [j, total] of totais) {
        if (vizinho(j, o).d < 0) expect(total).toBeGreaterThanOrEqual(meu - 1e-9);
        else expect(total).toBeLessThanOrEqual(meu + 1e-9);
      }
      if (fim) break;
    }
    expect(anterior).toBe(c.total);
  });
});

describe("corrida do ranking: a tela", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduced-motion"), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  });

  it("mostra quantos passou, as fotos dos vizinhos e quanto falta pro próximo", () => {
    const onFim = vi.fn();
    const { container } = render(<CorridaRanking corrida={corridaDeExemplo(170)} porVenda={10} exemplo onFim={onFim} />);
    expect(screen.getByText("passou 26 pessoas")).toBeInTheDocument();
    expect(screen.getByText("falta 1 venda")).toBeInTheDocument();
    expect(screen.getByText("e você passa Edu")).toBeInTheDocument();
    // the same line of the ranking: online or not and then the league (02/01/2027), cents, verified badge, and the initials for whoever has no photo
    expect(screen.getAllByText(/^(· )?BRONZE/).length).toBeGreaterThan(5);
    expect(screen.getAllByText(/^ativo há/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/R\$\s170,00/).length).toBe(1);
    expect(screen.getAllByRole("img", { name: "Verificado" }).length).toBeGreaterThan(0);
    expect(container.querySelectorAll('img[src*="/avatares/"]').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Ver meu relatório" }));
    expect(onFim).toHaveBeenCalledOnce();
  });

  it("quando desce diz quantos passaram", () => {
    render(<CorridaRanking corrida={corridaDeExemplo(170, 123, 130)} porVenda={10} onFim={vi.fn()} />);
    expect(screen.getByText("7 passaram você")).toBeInTheDocument();
  });

  it("troca de liga no caminho: o nome da liga aparece no fim", () => {
    render(<CorridaRanking corrida={corridaDeExemplo(5000, 52, 41)} porVenda={10} onFim={vi.fn()} />);
    expect(screen.getByText("Você subiu pra liga PLATINA")).toBeInTheDocument();
  });

  it("o som desliga e a escolha fica guardada", () => {
    render(<CorridaRanking corrida={corridaDeExemplo(170)} porVenda={10} onFim={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Desligar o som" }));
    expect(localStorage.getItem("orbis_sounds_enabled")).toBe("false");
    localStorage.removeItem("orbis_sounds_enabled");
  });
});
