/* The new start in the iPhone app (App Store 2.5.19): the date of the account decides who lives it, the offers
   are Apple's, and nothing depends on browser notices. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u" } }) }));
vi.mock("@/shared/lib/alvo", () => ({ ALVO_IOS: true }));
vi.mock("@/shared/components/assinatura-loja", () => ({
  TelaAssinarPelaApple: ({ onFechar }: { onFechar: () => void }) => <button type="button" onClick={onFechar}>planos da Apple</button>,
  PlanosNoIphone: () => null, SemVendaNoIphone: () => null, soComAssinatura: () => () => <p>venda do site</p>,
}));
const resumo = { hoje: "2027-01-05", fim: "2027-01-07", assinante: false, dias_vendidos: 2, vendido: 480, vendido_hoje: 200, gasto: 90, gasto_hoje: 40, vendas: 40, no_pix: 30, abordagens_hoje: 0, lugar: 12, horas: [{ hora: 9, total: 100 }, { hora: 15, total: 380 }], pode_dia_extra: false };
vi.mock("./api/use-comeco", async (orig) => ({ ...(await orig<object>()), useComeco: () => ({ data: null }), useResumoDoComeco: () => ({ data: resumo, isFetching: false }), useGuardarAviso: () => ({}) }));
vi.mock("./lib/use-plano-salvo", () => ({ usePlanoSalvo: () => ({ data: { diaria: 200, metaMensal: 4800, horaInicio: 9 }, isLoading: false }) }));
vi.mock("./components/ofertas", async (orig) => ({ ...(await orig<object>()), OfertaPrincipal: (await vi.importActual<typeof import("./components/ofertas.ios")>("./components/ofertas.ios")).OfertaPrincipal }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));

import { contaDoComeco } from "./api/use-comeco.ios";
import { CustoDoDia } from "./components/custo-do-dia";
import { DepoisDoDia } from "./components/depois-do-dia";
import { listaDoDia } from "./lib/fechamento";
import { useAvisos } from "./lib/use-avisos.ios";

describe("começo novo no iPhone", () => {
  beforeEach(() => localStorage.clear());

  it("a data da conta decide, com a chave do servidor ligada ou desligada", () => {
    for (const novo of [true, false]) {
      const estado = { pode_marcar: novo, novo, combinado: null };
      expect(contaDoComeco("2026-12-29T12:00:00Z", estado).novo).toBe(true);
      expect(contaDoComeco("2026-11-01T12:00:00Z", estado).novo).toBe(false);
      expect(contaDoComeco(undefined, estado).novo).toBe(false);
    }
    // whoever already marked a day goes on in it
    expect(contaDoComeco("2026-11-01T12:00:00Z", { pode_marcar: false, novo: false, combinado: { dia: "2027-01-05", hora: 9, tem_aviso: false } }).novo).toBe(true);
  });

  it("não pede aviso do navegador", async () => {
    const a = useAvisos("u", null, 200);
    expect(a.pode).toBe(false);
    expect(await a.pedir()).toBe("sem-suporte");
  });

  it("fim do 2º dia: melhor hora, planos da Apple, e fechar segue a vida", async () => {
    const sair = vi.fn();
    render(<DepoisDoDia userId="u" fixar={null} onSair={sair} />);
    fireEvent.click(await screen.findByRole("button", { name: "CONTINUAR" }));
    fireEvent.click(await screen.findByRole("button", { name: "planos da Apple" }));
    await waitFor(() => expect(sair).toHaveBeenCalled());
  });

  it("não manda pra tela que o iPhone não tem, nem mostra a venda do site no custo do dia", () => {
    const { testar } = listaDoDia(resumo, { diaria: 200, lugarAntes: null, abriu: [], temPlano: true });
    expect(testar.map((x) => x.rota)).not.toContain("/bank-connections");
    render(<CustoDoDia onPronto={vi.fn()} />);
    expect(screen.queryByText("venda do site")).not.toBeInTheDocument();
  });
});
