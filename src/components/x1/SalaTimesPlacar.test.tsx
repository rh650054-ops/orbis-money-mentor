import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/shared/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("./x1-sala-lib", async (orig) => ({ ...(await orig<typeof import("./x1-sala-lib")>()), aindaEntra: () => true }));

import { SalaTimesPlacar } from "./SalaTimesPlacar";
import type { Sala, SalaTime } from "./x1-sala-lib";

const pessoa = (id: string) => ({ user_id: id, status: "dentro" as const, nome: id, avatar: null, patente: "NOVATO", total: 0, posicao: null, premio: 0, convidado_por: null });
const sala: Sala = { id: "s1", dono: "rick", nome: "Desafio entre estados", scheduled_date: "2026-12-19", stakes_amount: 0, apostaReal: 0, vagas: 6, status: "open", pote: 0, fee_amount: 0, result_notes: null, created_at: "", lutadores: ["rick", "ana", "yan", "mohamed"].map(pessoa) };
const time = (id: string, nome: string, ordem: number, total: number, posicao: number, dentro: string[], convidados: string[] = []): SalaTime => ({ id, nome, ordem, porTime: 2, total, posicao, dentro, convidados });

describe("SalaTimesPlacar (versus)", () => {
  it("shows each team side by side with badge and sum, the leader phrase and the empty-team warning", () => {
    const ts = [time("t1", "São Paulo", 1, 640, 1, ["rick", "ana"]), time("t2", "Rio de Janeiro", 2, 410, 2, ["yan"]), time("t3", "Porto Alegre", 3, 0, 3, [], ["mohamed"])];
    render(<SalaTimesPlacar sala={sala} times={ts} uid="rick" onMudou={() => {}} />);
    expect(screen.getByText("SP")).toBeTruthy();
    expect(screen.getByText("RJ")).toBeTruthy();
    expect(screen.getByText("SEU TIME")).toBeTruthy();
    expect(screen.getByText(/São Paulo lidera por R\$\s?230/)).toBeTruthy();
    expect(screen.getByText(/Porto Alegre ainda não tem ninguém/)).toBeTruthy();
    expect(screen.getByText(/mohamed foi chamado/i)).toBeTruthy();
  });
  it("no positions while nobody sold, and someone from the link can enter a team with a spot", () => {
    const ts = [time("t1", "São Paulo", 1, 0, 1, ["rick", "ana"]), time("t2", "Rio de Janeiro", 2, 0, 1, ["yan"])];
    render(<SalaTimesPlacar sala={sala} times={ts} uid="visitante" onMudou={() => {}} />);
    expect(screen.queryByText("1º")).toBeNull();
    expect(screen.getByText(/Ninguém vendeu ainda/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /ENTRAR/ })).toHaveLength(1);
  });
});
