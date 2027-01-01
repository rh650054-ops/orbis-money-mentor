/* The order of the closing: costs (new accounts) -> ranking race -> report -> what comes next. */
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const gravar = vi.fn(() => Promise.resolve());
let viuHoje = false;
const sair = vi.fn();
let corrida: { data: unknown; error: unknown; isPending: boolean } = { data: null, error: null, isPending: false };
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/features/comeco", async () => ({
  CustoDoDia: ({ onPronto }: { onPronto: (c: unknown[]) => void }) => <button onClick={() => onPronto([{ valor: 5 }])}>custo</button>,
  DepoisDoDia: ({ onSair }: { onSair: () => void }) => <button onClick={onSair}>depois</button>,
  jaViuDepoisDoDia: () => viuHoje,
  useGravarCustos: () => ({ mutateAsync: gravar, isPending: false }),
  useResumoDoComeco: () => ({ data: null }),
}));
vi.mock("@/features/volta", () => ({
  AvisoNoFim: ({ saindo, children }: { saindo: boolean; children: ReactNode }) => (saindo ? <p>pergunta do aviso</p> : <>{children}</>), useVoltaEmDia: vi.fn(),
}));
vi.mock("@/features/corrida-ranking/api/use-corrida-ranking", () => ({ useCorridaRanking: () => corrida }));

import { corridaDeExemplo } from "@/features/corrida-ranking";
import { FimDoDefcon, useEtapaDoFim } from "./fim-do-defcon";

function Tela({ fase, novo }: { fase: string; novo: boolean }) {
  const fim = useEtapaDoFim(fase, true);
  if (fase === "running") return <p>vendendo</p>;
  return <MemoryRouter><FimDoDefcon fim={fim} userId="u" novo={novo} pronto porVenda={10} onSair={sair}><p>relatório</p><button onClick={fim.finalizar}>finalizar</button></FimDoDefcon></MemoryRouter>;
}

describe("fim do DEFCON", () => {
  beforeEach(() => {
    corrida = { data: null, error: null, isPending: false };
    viuHoje = false; sair.mockReset();
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduced-motion"), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  });

  it("dia que já estava fechado abre direto no relatório", () => {
    render(<Tela fase="abandoned" novo />);
    expect(screen.getByText("relatório")).toBeInTheDocument();
  });

  it("conta antiga: corrida e depois o relatório, sem pergunta de custo", () => {
    corrida = { data: corridaDeExemplo(170), error: null, isPending: false };
    const { rerender } = render(<Tela fase="running" novo={false} />);
    rerender(<Tela fase="abandoned" novo={false} />);
    expect(screen.queryByText("custo")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver meu relatório" }));
    expect(screen.getByText("relatório")).toBeInTheDocument();
  });

  it("corrida desligada no servidor: o relatório abre sozinho, como sempre", () => {
    const { rerender } = render(<Tela fase="running" novo={false} />);
    rerender(<Tela fase="finished" novo={false} />);
    expect(screen.getByText("relatório")).toBeInTheDocument();
  });

  it("conta nova: custo salvo, relatório e o que vem depois", async () => {
    const { rerender } = render(<Tela fase="running" novo />);
    rerender(<Tela fase="abandoned" novo />);
    fireEvent.click(screen.getByText("custo"));
    expect(await screen.findByText("relatório")).toBeInTheDocument();
    expect(gravar).toHaveBeenCalledWith([{ valor: 5 }]);
    fireEvent.click(screen.getByText("finalizar"));
    expect(screen.getByText("depois")).toBeInTheDocument();
  });

  it("conta antiga: ao finalizar, passa pela pergunta do aviso", () => {
    const { rerender } = render(<Tela fase="running" novo={false} />);
    rerender(<Tela fase="finished" novo={false} />);
    fireEvent.click(screen.getByText("finalizar"));
    expect(screen.getByText("pergunta do aviso")).toBeInTheDocument();
  });

  it("conta nova: a pergunta só vem na noite em que o começo não mostrou nada", () => {
    const { unmount } = render(<Tela fase="finished" novo />);
    fireEvent.click(screen.getByText("finalizar"));
    fireEvent.click(screen.getByText("depois"));
    expect(screen.getByText("pergunta do aviso")).toBeInTheDocument();
    unmount();
    viuHoje = true;
    render(<Tela fase="finished" novo />);
    fireEvent.click(screen.getByText("finalizar"));
    fireEvent.click(screen.getByText("depois"));
    expect(screen.queryByText("pergunta do aviso")).not.toBeInTheDocument();
    expect(sair).toHaveBeenCalledTimes(1);
  });
});
