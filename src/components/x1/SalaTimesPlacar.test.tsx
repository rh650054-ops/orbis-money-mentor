import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/shared/hooks/use-toast", () => ({ toast: vi.fn() }));

import { SalaTimesPlacar } from "./SalaTimesPlacar";
import * as lib from "./x1-sala-lib";
import type { Sala, SalaTime } from "./x1-sala-lib";

const pessoa = (id: string) => ({ user_id: id, status: "dentro" as const, nome: id, avatar: null, patente: "NOVATO", total: 0, posicao: null, premio: 0, convidado_por: null });
const sala: Sala = { id: "s1", dono: "rick", nome: "Estados", scheduled_date: "2026-12-19", stakes_amount: 0, apostaReal: 0, vagas: 4, status: "open", pote: 0, fee_amount: 0, result_notes: null, created_at: "", lutadores: ["rick", "ana", "bia"].map(pessoa) };
const times: SalaTime[] = [
  { id: "t1", nome: "SP", ordem: 1, porTime: 2, total: 400, posicao: 2, dentro: ["rick", "ana"], convidados: [] },
  { id: "t2", nome: "RJ", ordem: 2, porTime: 2, total: 500, posicao: 1, dentro: ["bia"], convidados: [] },
];

describe("SalaTimesPlacar", () => {
  it("shows each team's sum, leader first, and lets someone from the link join a team with a spot", () => {
    vi.spyOn(lib, "aindaEntra").mockReturnValue(true);
    render(<SalaTimesPlacar sala={sala} times={times} uid="visitante" onMudou={() => {}} />);
    const nomes = screen.getAllByText(/^(SP|RJ)$/).map((n) => n.textContent);
    expect(nomes).toEqual(["RJ", "SP"]);
    expect(screen.getByText(/R\$\s?500/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /ENTRAR NO RJ/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /ENTRAR NO SP/ })).toBeNull();
  });
  it("the owner can rename any team", () => {
    render(<SalaTimesPlacar sala={sala} times={times} uid="rick" onMudou={() => {}} />);
    expect(screen.getByRole("button", { name: "Editar nome do RJ" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /ENTRAR NO/ })).toBeNull();
  });
});
