import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
import { ContagemDoDiaCard } from "./contagem-do-dia-card";

const linha = (id: string, nome: string, levou: number) => ({ product_id: id, variant_id: null, nome, levou, vendidas: 0, preco: 20 });
const dois = { dia: "2027-01-02", itens: [linha("a", "Maracujá", 20), linha("b", "Morango", 20)], lancadas: 22, contagem: null };
let estado: unknown;
let salvar: (a: { p_itens: unknown; p_motivo: string | null }) => unknown;
const onSalvo = vi.fn();
const abrir = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ContagemDoDiaCard userId="u" dia="2027-01-02" onSalvo={onSalvo} /></QueryClientProvider>);
const digita = (nome: string, n: string) => fireEvent.change(screen.getByLabelText(`Voltaram ${nome}`), { target: { value: n } });

describe("contagem no fim do dia", () => {
  beforeEach(() => {
    localStorage.clear(); onSalvo.mockClear(); estado = dois;
    salvar = (a) => { estado = { ...dois, contagem: { itens: a.p_itens, motivo: a.p_motivo } }; return { data: estado, error: null }; };
    rpc.mockReset().mockImplementation(async (fn: string, a: never) => (fn === "mercadoria_contagem_salvar" ? salvar(a) : { data: estado, error: null }));
  });

  it("conta os dois sabores, fecha certinho e dá a baixa", async () => {
    abrir();
    expect(await screen.findByText("O que voltou na caixa?")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Dar baixa no estoque" }) as HTMLButtonElement).disabled).toBe(true);
    digita("Maracujá", "6"); digita("Morango", "12");
    expect(screen.getByText(/Fechou certinho: 22 saíram e 22 foram vendidas/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dar baixa no estoque" }));
    expect(await screen.findByText("Estoque certo")).toBeTruthy();
    const itens = [{ product_id: "a", variant_id: null, levou: 20, voltou: 6 }, { product_id: "b", variant_id: null, levou: 20, voltou: 12 }];
    expect(rpc).toHaveBeenCalledWith("mercadoria_contagem_salvar", { p_dia: "2027-01-02", p_itens: itens, p_motivo: null });
    expect(onSalvo).toHaveBeenCalledWith(itens);
  });

  it("saiu a mais: pergunta o que foi, sem travar", async () => {
    abrir(); await screen.findByText("O que voltou na caixa?");
    digita("Maracujá", "5"); digita("Morango", "11");
    expect(screen.getByText(/Saíram 2 a mais/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Brinde ou perda" }));
    fireEvent.click(screen.getByRole("button", { name: "Dar baixa no estoque" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("mercadoria_contagem_salvar", expect.objectContaining({ p_motivo: "brinde_perda" })));
  });

  it("vendeu mais do que saiu: 'Peguei mais' abre quanto levou no total", async () => {
    abrir(); await screen.findByText("O que voltou na caixa?");
    digita("Maracujá", "10"); digita("Morango", "12");
    expect(screen.getByText(/Você vendeu 4 a mais/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Peguei mais" }));
    fireEvent.change(screen.getByLabelText("Levou Maracujá"), { target: { value: "24" } });
    expect(screen.getByText(/Fechou certinho/)).toBeTruthy();
  });

  it("sem internet: avisa, e o que foi contado volta ao abrir de novo", async () => {
    salvar = () => ({ data: null, error: { message: "Failed to fetch" } });
    const t = abrir(); await screen.findByText("O que voltou na caixa?");
    digita("Maracujá", "6"); digita("Morango", "12");
    fireEvent.click(screen.getByRole("button", { name: "Dar baixa no estoque" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/guardado aqui/);
    t.unmount(); abrir(); await screen.findByText("O que voltou na caixa?");
    expect((screen.getByLabelText("Voltaram Maracujá") as HTMLInputElement).value).toBe("6");
  });

  it("contar depois vira uma linha e pode voltar", async () => {
    abrir(); fireEvent.click(await screen.findByRole("button", { name: "Contar depois" }));
    expect(screen.getByText("Caixa sem contar")).toBeTruthy();
    fireEvent.click(screen.getByText("Contar agora"));
    expect(screen.getByText("O que voltou na caixa?")).toBeTruthy();
  });

  it("um produto só: um toque", async () => {
    estado = { ...dois, itens: [linha("a", "Bala", 20)], lancadas: 18 };
    abrir(); expect(await screen.findByText("Voltaram 2 de Bala?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Isso" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("mercadoria_contagem_salvar", expect.objectContaining({ p_itens: [{ product_id: "a", variant_id: null, levou: 20, voltou: 2 }] })));
  });

  it("quem não disse o que levou, ou um servidor sem a função, não ganha passo nenhum", async () => {
    estado = { ...dois, itens: [linha("a", "Bala", 0)] };
    const t = abrir(); await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(t.container.textContent).toBe(""); t.unmount();
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    const t2 = abrir(); await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(t2.container.textContent).toBe("");
  });
});
