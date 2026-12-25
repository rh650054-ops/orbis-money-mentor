/* 25/12/2026: with 6 people in the group X1 the running screen pushed Pausar and Encerrar out of the
   phone. jsdom has no layout, so this guards the structure that makes it impossible: whatever grows
   lives inside the scrolling middle, and the actions and the footer live outside it. */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { X1LiveState } from "@/hooks/useX1DefconAlert";

vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in", "order", "gte", "limit"]) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
  return { supabase: { from: () => q } };
});
const cla = vi.hoisted(() => ({ ligado: false }));
vi.mock("@/app/so-web", async () => ({ DefconX1Live: (await import("./DefconX1Live")).DefconX1Live, useClaNoFoco: () => cla.ligado, ClaFaixaFoco: () => (cla.ligado ? <ol data-testid="cla" /> : null) }));
vi.mock("@/components/conectar/banco-pix", () => ({ usePixDoBanco: () => ({ pix: { temBanco: true, total: 10, ultimaSync: null } }), horaDaLeitura: () => "" }));
vi.mock("@/hooks/useDefconLoadout", () => { const v = { loadout: [], products: [], reload: () => {} }; return { useDefconLoadout: () => v }; });
vi.mock("@/components/QuickExpenseButton", () => ({ default: () => null }));
vi.mock("./DefconSmartNotification", () => ({ DefconSmartNotification: () => null }));
import { DefconRunning } from "./DefconRunning";

const x1 = (n: number): X1LiveState => ({
  hasDuel: true, oppName: "Pessoa1", oppAvatar: null, myAvatar: null, myName: "Eu", my: 10, opp: 20, stakes: 0, lead: "opp", event: null, dismissEvent: () => {},
  grupo: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, nome: `Pessoa${i + 1}`, avatar: null, total: (n - i) * 10, eu: i === n - 1, pos: i + 1, subindo: false })),
});
const noop = () => {};

describe("running screen: the pause button is always on screen", () => {
  it.each([[6, 100], [8, 1000], [30, 1000]])("group of %i, sold %i of 500", (n, vendido) => {
    render(
      <MemoryRouter>
        <DefconRunning userId="u" dailyGoal={500} totalSold={vendido} currentBlock={null} currentBlockIndex={2} totalBlocks={6}
          remainingSeconds={1800} blockStartedAt={new Date()} blockEndTime={new Date()} lunchPauseUsed={false} blockApproaches={7}
          totalApproaches={7} totalSalesCount={4} blockSalesCount={4} onAddSale={noop} onAddApproach={noop} onAddOccurrence={noop}
          onEnd={noop} onLunchPause={noop} x1Live={x1(n)} foco={<span>focus</span>} />
      </MemoryRouter>,
    );
    const miolo = screen.getByTestId("foco-miolo");
    expect(miolo.className).toMatch(/overflow-y-auto/);
    expect(miolo.className).toMatch(/min-h-0/);
    expect(miolo).toContainElement(screen.getByRole("list"));
    for (const nome of [/Pausar/, /Encerrar/, /Ocorrência/, /^Venda$/, /Abordagem/, /Gorjeta/]) {
      expect(miolo).not.toContainElement(screen.getByRole("button", { name: nome }));
    }
  });
  it("clan board, no X1 (iPhone): same rule, and the clock shrinks", () => {
    cla.ligado = true;
    render(<MemoryRouter><DefconRunning userId="u" dailyGoal={500} totalSold={100} currentBlock={null} currentBlockIndex={2} totalBlocks={6}
      remainingSeconds={1800} blockStartedAt={new Date()} blockEndTime={new Date()} lunchPauseUsed={false} blockApproaches={7}
      totalApproaches={7} totalSalesCount={4} blockSalesCount={4} onAddSale={noop} onAddApproach={noop} onAddOccurrence={noop}
      onEnd={noop} onLunchPause={noop} x1Live={undefined} /></MemoryRouter>);
    const miolo = screen.getByTestId("foco-miolo");
    expect(miolo).toContainElement(screen.getByTestId("cla"));
    expect(miolo.innerHTML).toContain("9vh");
    for (const nome of [/Pausar/, /Encerrar/]) expect(miolo).not.toContainElement(screen.getByRole("button", { name: nome }));
  });
});
