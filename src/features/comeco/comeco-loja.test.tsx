/* Inside the store app no notice reaches the phone: the start does not promise one nor ask when to ask again. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ComecoNovo } from "./components/comeco-novo";
import { montarPlano } from "./lib/plano-do-comeco";

const responder = vi.fn();
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("./api/use-comeco", () => ({ useResponderQuando: () => ({ mutate: responder, isPending: false }), useGuardarAviso: () => ({ mutateAsync: vi.fn() }) }));
vi.mock("./api/use-gravar", () => ({ useCriarPrimeiroProduto: () => ({ mutate: vi.fn() }) }));

describe("começo novo no app da loja", () => {
  it("não promete chamar na hora, e 'ainda não sei' vai direto pro treino", () => {
    const onTreino = vi.fn();
    render(<ComecoNovo userId="u" estado={{ pode_marcar: true, novo: true, hoje: "2026-12-28", cadastro: "2026-12-28", fim: "2026-12-31", chave: "B", combinado: null }}
      parou={{ passo: "quando", preco: 10, plano: montarPlano(4800, 6, 9) }} fixar={null} onPasso={vi.fn()} onTreino={onTreino} />);
    expect(screen.queryByText(/te chamo na hora/)).not.toBeInTheDocument();
    expect(screen.getByText(/deixo tudo pronto/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Outro dia/ }));
    fireEvent.click(screen.getByRole("button", { name: "ainda não sei" }));
    expect(onTreino).toHaveBeenCalledWith("marcado");
    expect(responder).not.toHaveBeenCalled();
  });
});
