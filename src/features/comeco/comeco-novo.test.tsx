/* The first minutes of a new account: what is saved in each of the three ways, and that nothing is asked twice. */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ComecoNovo } from "./components/comeco-novo";
import { montarPlano } from "./lib/plano-do-comeco";
import type { EstadoComeco } from "./types";

const responder = vi.fn((_r: unknown, o?: { onSuccess?: () => void }) => o?.onSuccess?.());
const produto = vi.fn();
const salvarPlano = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("./api/use-comeco", () => ({
  useResponderQuando: () => ({ mutate: responder, isPending: false }),
  useGuardarAviso: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("./api/use-gravar", () => ({ useCriarPrimeiroProduto: () => ({ mutate: produto }) }));
vi.mock("@/shared/onboarding/plano", async (orig) => ({ ...(await orig<object>()), salvarPlano: (...a: unknown[]) => { salvarPlano(...a); return Promise.resolve(); }, salvarHoraInicio: vi.fn(() => Promise.resolve()), carregarPlano: vi.fn(() => Promise.resolve(null)) }));

const novo: EstadoComeco = { pode_marcar: true, novo: true, hoje: "2026-12-28", cadastro: "2026-12-28", fim: "2026-12-31", chave: null, combinado: null };
function ateQuando(onTreino = vi.fn(), onPasso = vi.fn()) {
  render(<ComecoNovo userId="u" estado={novo} fixar={null} onPasso={onPasso} onTreino={onTreino} />);
  expect(screen.getByRole("button", { name: "CONTINUAR" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Mentos" }));
  fireEvent.click(screen.getByRole("button", { name: "R$ 10" }));
  fireEvent.click(screen.getByRole("button", { name: "CONTINUAR" }));
  fireEvent.click(screen.getByRole("button", { name: "10h" }));
  fireEvent.click(screen.getByRole("button", { name: "SALVAR MEU PLANO" }));
  return { onTreino, onPasso };
}

describe("começo novo", () => {
  beforeEach(() => { responder.mockClear(); produto.mockClear(); salvarPlano.mockClear(); });

  it("salva o produto e o plano, com a hora", () => {
    const { onPasso } = ateQuando();
    expect(produto).toHaveBeenCalledWith({ nome: "Mentos", emoji: "🍬", preco: 10 }, expect.anything());
    expect(salvarPlano).toHaveBeenCalledWith("u", expect.objectContaining({ metaMensal: 4800, diasSemana: 6, diaria: 200, horaInicio: 10 }));
    expect(onPasso.mock.calls).toEqual([[2], [3]]);
  });

  it("plano igual ao Editar Planejamento: dias marcados um a um, horas por dia e a mesma conta", () => {
    render(<ComecoNovo userId="u" estado={novo} parou={{ passo: "plano", preco: 10, plano: null }} fixar={null} onPasso={vi.fn()} onTreino={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "segunda" }));
    fireEvent.click(screen.getByRole("button", { name: "terça" }));
    fireEvent.click(screen.getByRole("button", { name: "domingo" }));
    fireEvent.click(screen.getByRole("button", { name: "menos horas por dia" }));
    fireEvent.click(screen.getByRole("button", { name: "menos horas por dia" }));
    expect(screen.getByText(/2 dias de folga/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "SALVAR MEU PLANO" }));
    expect(salvarPlano).toHaveBeenCalledWith("u", expect.objectContaining({
      metaMensal: 4800, diasSemana: 5, horasDia: 6, semana: 1200, diaria: 240, hora: 40, horaInicio: 9, dias: ["wednesday", "thursday", "friday", "saturday", "sunday"],
    }));
  });

  it("o último dia marcado não sai: sem dia de trabalho não tem plano", () => {
    render(<ComecoNovo userId="u" estado={novo} parou={{ passo: "plano", preco: 10, plano: null }} fixar={null} onPasso={vi.fn()} onTreino={vi.fn()} />);
    for (const d of ["segunda", "terça", "quarta", "quinta", "sexta", "sábado"]) fireEvent.click(screen.getByRole("button", { name: d }));
    expect(screen.getByRole("button", { name: "sábado" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/6 dias de folga/)).toBeInTheDocument();
  });

  it("agora: vai pro treino sem esperar o servidor", () => {
    const { onTreino } = ateQuando();
    fireEvent.click(screen.getByRole("button", { name: /^Agora/ }));
    expect(responder).toHaveBeenCalledWith({ tipo: "agora", hora: 10 }, expect.anything());
    expect(onTreino).toHaveBeenCalledWith("agora");
  });

  it("amanhã: marca o dia seguinte na hora do plano e vai pro treino", () => {
    const { onTreino } = ateQuando();
    fireEvent.click(screen.getByRole("button", { name: /^Amanhã/ }));
    expect(responder).toHaveBeenCalledWith({ tipo: "dia", dia: "2026-12-29", hora: 10 }, expect.anything());
    expect(onTreino).toHaveBeenCalledWith("marcado");
  });

  it("outro dia, ainda não sei: guarda só quando perguntar", () => {
    const { onTreino } = ateQuando();
    fireEvent.click(screen.getByRole("button", { name: /^Outro dia/ }));
    fireEvent.click(screen.getByRole("button", { name: "ainda não sei" }));
    fireEvent.click(screen.getByRole("button", { name: /^No fim de semana/ }));
    expect(responder).toHaveBeenCalledWith({ tipo: "perguntar", quando: "fim_de_semana", hora: 10 }, expect.anything());
    expect(onTreino).toHaveBeenCalledWith("marcado");
  });

  it("quem fechou o app depois de marcar não responde tudo de novo", () => {
    const onTreino = vi.fn();
    render(<ComecoNovo userId="u" estado={{ ...novo, pode_marcar: false, combinado: { dia: "2026-12-29", hora: 9, tem_aviso: false } }} fixar={null} onPasso={vi.fn()} onTreino={onTreino} />);
    expect(screen.queryByText("e por quanto?")).not.toBeInTheDocument();
    expect(onTreino).toHaveBeenCalledWith("marcado");
  });

  it("parou no plano: volta nele, com o preço que já salvou", () => {
    const onPasso = vi.fn();
    render(<ComecoNovo userId="u" estado={novo} parou={{ passo: "plano", preco: 5, plano: null }} fixar={null} onPasso={onPasso} onTreino={vi.fn()} />);
    expect(screen.queryByText("e por quanto?")).not.toBeInTheDocument();
    expect(screen.getByText(/40 vendas/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "SALVAR MEU PLANO" }));
    expect(onPasso.mock.calls).toEqual([[3]]);
    expect(produto).not.toHaveBeenCalled();
  });

  it("parou em quando vai vender: volta nela, com a hora do plano salvo", () => {
    render(<ComecoNovo userId="u" estado={novo} parou={{ passo: "quando", preco: 5, plano: montarPlano(8000, 5, 14) }} fixar={null} onPasso={vi.fn()} onTreino={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /^Amanhã/ }));
    expect(responder).toHaveBeenCalledWith({ tipo: "dia", dia: "2026-12-29", hora: 14 }, expect.anything());
    expect(salvarPlano).not.toHaveBeenCalled();
  });
});
