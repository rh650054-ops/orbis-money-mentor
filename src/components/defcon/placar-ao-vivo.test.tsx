import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} })); // X1Avatar reaches the client
import { janelaDoPlacar, type PlacarPessoa } from "./placar-janela";
import { PlacarAoVivo } from "./placar-ao-vivo";

/** Fictional group of `n`, highest total first, with "me" at position `eu` (1-based; 0 = absent). */
const grupo = (n: number, eu: number): PlacarPessoa[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, nome: `Pessoa${i + 1} Teste`, avatar: null, total: (n - i) * 10, eu: i + 1 === eu, pos: i + 1 }));
const pos = (n: number, eu: number, max?: number) => janelaDoPlacar(grupo(n, eu), max).map((g) => g.pos);

describe("live group board: which rows fit", () => {
  it("any group size and position: at most 3 rows, always with me, who is right ahead and the leader", () => {
    for (let n = 1; n <= 30; n++) for (let eu = 1; eu <= n; eu++) {
      const linhas = pos(n, eu);
      expect(linhas.length).toBe(Math.min(3, n));
      expect(linhas).toEqual(expect.arrayContaining([1, eu, ...(eu > 1 ? [eu - 1] : [])]));
      expect(linhas).toEqual([...linhas].sort((a, b) => a - b));
    }
  });
  it("fills the spare row with the neighbour below, or above when I am last", () => {
    expect(pos(6, 4)).toEqual([1, 3, 4]);
    expect(pos(6, 1)).toEqual([1, 2, 3]);
    expect(pos(6, 2)).toEqual([1, 2, 3]);
    expect(pos(8, 8)).toEqual([1, 7, 8]);
  });
  it("without me in the group shows the top", () => expect(pos(8, 0)).toEqual([1, 2, 3]));
});

describe("PlacarAoVivo", () => {
  const abrir = (n: number, eu: number, aoTocar = vi.fn()) => {
    render(<PlacarAoVivo titulo="X1 AO VIVO" grupo={grupo(n, eu)} status="s" aoTocar={aoTocar} rotuloToque="Abrir arena do X1" />);
    return aoTocar;
  };
  it("8 people: 3 rows, and 'ver os 8' opens everyone without leaving the screen", () => {
    const aoTocar = abrir(8, 5);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: /ver os 8/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(aoTocar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /ver menos/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });
  it("3 people fit: no 'ver os'", () => {
    abrir(3, 2);
    expect(screen.queryByRole("button", { name: /ver os/ })).toBeNull();
  });
  it("tapping the card opens the arena", () => {
    const aoTocar = abrir(6, 4);
    fireEvent.click(screen.getByRole("button", { name: "Abrir arena do X1" }));
    expect(aoTocar).toHaveBeenCalledTimes(1);
  });
});
