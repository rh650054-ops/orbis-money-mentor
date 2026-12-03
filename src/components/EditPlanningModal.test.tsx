import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

let perfil: Record<string, unknown> | null = null;
const gravado: Record<string, unknown>[] = [];
vi.mock("@/integrations/supabase/client", () => {
  const q = (tabela: string) => {
    const c: Record<string, unknown> = {};
    for (const m of ["select", "eq", "insert", "delete", "in", "upsert"]) c[m] = () => c;
    c.update = (v: Record<string, unknown>) => { if (tabela === "profiles") gravado.push(v); return c; };
    c.maybeSingle = async () => ({ data: tabela === "profiles" ? perfil : null, error: null });
    c.then = (r: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(r);
    return c;
  };
  return { supabase: { from: q, rpc: async () => ({ data: null, error: null }) } };
});

import { EditPlanningModal } from "./EditPlanningModal";

const abrir = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <EditPlanningModal userId="u-1" isOpen onClose={() => {}} />
  </QueryClientProvider>,
);
const dias = () => (screen.getByLabelText(/Dias\/semana/) as HTMLInputElement).value;
const diaria = () => screen.getByText("Diária").nextElementSibling?.textContent?.replace(/\s/g, " ");

beforeEach(() => { perfil = null; gravado.length = 0; });

describe("Editar planejamento", () => {
  it("o modal rola: o Salvar é alcançável em celular pequeno (antes: overflow-hidden escondia o botão)", async () => {
    abrir();
    const dialog = await screen.findByRole("dialog");
    expect(dialog.className).toMatch(/overflow-y-auto/);
    expect(dialog.className).not.toMatch(/(^|\s)overflow-hidden(\s|$)/);
  });

  it("os dias marcados definem os dias/semana: o número não pode ser digitado à parte", async () => {
    perfil = { monthly_goal: 10000, goal_hours: 9, weekly_work_days: 6, working_days: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] };
    abrir();
    await waitFor(() => expect(dias()).toBe("6"));
    expect((screen.getByLabelText(/Dias\/semana/) as HTMLInputElement).readOnly).toBe(true);
    expect(diaria()).toBe("R$ 416,67");                       // 10.000 ÷ (6 × 4)
    fireEvent.click(screen.getByRole("button", { name: "D" })); // marca domingo
    expect(dias()).toBe("7");
    expect(diaria()).toBe("R$ 357,14");                       // 10.000 ÷ (7 × 4)
  });

  it("conta antiga contraditória (7 digitado, 6 marcados): mostra o aviso e só muda ao salvar, preservando a meta mensal", async () => {
    perfil = { monthly_goal: 10000, goal_hours: 9, weekly_work_days: 7, working_days: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] };
    abrir();
    await waitFor(() => expect(dias()).toBe("6"));
    expect(screen.getByText(/estava com 7 dias\/semana, mas 6 dias marcados/)).toBeTruthy();
    expect(gravado).toHaveLength(0);                           // abrir não grava nada
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(gravado).toHaveLength(1));
    expect(gravado[0]).toMatchObject({ monthly_goal: 10000, weekly_work_days: 6, goal_hours: 9 });
    expect(Number(gravado[0]?.base_daily_goal)).toBeCloseTo(416.67, 2);
  });

  it("conta sem dias marcados: marca os primeiros N dias a partir de segunda, mantendo a contagem", async () => {
    perfil = { monthly_goal: 4200, goal_hours: 8, weekly_work_days: 6, working_days: null };
    abrir();
    await waitFor(() => expect(dias()).toBe("6"));
    expect(screen.getByRole("button", { name: "D" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByText(/estava com/)).toBeNull();
  });
});
