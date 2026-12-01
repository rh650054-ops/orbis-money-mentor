import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/shared/api", () => ({ supabase: {}, createQueryKeys: () => ({ all: ["indica"], detail: (k: string) => ["indica", k] }) }));
vi.mock("@/shared/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("@/shared/lib/link-externo", () => ({ abrirLinkExterno: vi.fn() }));

const { estado, participar, pedir } = vi.hoisted(() => ({
  estado: { data: null as unknown },
  participar: vi.fn(),
  pedir: vi.fn(),
}));
vi.mock("../api/use-indica", () => ({
  useIndicaPainel: () => ({ isLoading: false, isError: false, data: estado.data, refetch: vi.fn() }),
  useParticipar: () => ({ mutate: participar, isPending: false }),
  usePedirSaque: () => ({ mutate: pedir, isPending: false }),
}));

import IndicaPage from "./indica-page";
import { painelParticipanteSchema, painelSchema } from "../types";

const regras = { pct: 30, saque_minimo: 50, dia_pagamento: 10, dia_corte: 5, proximo_pagamento: "10/12/2026", prazo_pedido: "05/12/2026", validade_dias: 90, precos: { essencial: 29.9, pro_mensal: 49.9, pro_anual: 337.45 } };
const participante = painelParticipanteSchema.parse({
  participa: true, bloqueado: false, ativo: true, vant_id: "VANT-7X4K9P2M", codigo: "7X4K9P2M", link: "https://app.vantapp.com.br/i/7X4K9P2M",
  saldo: { disponivel: 35.88, pendente: 14.97, em_analise: 1, em_processamento: 0, pago: 0 },
  saque_minimo: 50, falta_para_saque: 14.12, primeiro_saque: true, pode_sacar: false, pix: null,
  funil: { cliques: 128, cadastros: 14, testes: 5, assinantes: 5 },
  comissoes: [
    { id: 1, cliente: "Marcos S.", plano: "Pro mensal", valor: 14.97, origem: "hotmart", data: "28/11/2026", libera_em: "06/12/2026", estado: "pendente" },
    { id: 2, cliente: "Ana P.", plano: "Essencial", valor: 8.52, origem: "hotmart", data: "18/11/2026", libera_em: "26/11/2026", estado: "disponivel" },
    { id: 3, cliente: "Bruna L.", plano: "Pro anual", valor: 0, origem: "apple", data: "20/11/2026", libera_em: null, estado: "em_analise" },
  ],
  indicados: [{ cliente: "Júlia R.", estado: "em_teste", desde: "29/11/2026" }],
  saques: [], regras,
});

const render_ = () => render(<MemoryRouter><IndicaPage /></MemoryRouter>);

describe("VANT Indica", () => {
  it("first voluntary visit: the presentation, joining only after accepting the terms", () => {
    estado.data = painelSchema.parse({ participa: false, pode_participar: true, termos_versao: "2026-11-30", regras });
    render_();
    expect(screen.getByText("30%")).toBeTruthy();
    const botao = screen.getByRole("button", { name: "QUERO COMEÇAR A GANHAR" }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(botao);
    expect(participar).toHaveBeenCalledWith("2026-11-30", expect.anything());
  });

  it("not a subscriber: explains, no button", () => {
    estado.data = painelSchema.parse({ participa: false, pode_participar: false, termos_versao: "2026-11-30", regras });
    render_();
    expect(screen.queryByRole("button", { name: "QUERO COMEÇAR A GANHAR" })).toBeNull();
    expect(screen.getByText(/para assinantes ativos/)).toBeTruthy();
  });

  it("joined: balance, pending, the dynamic message, link, WhatsApp, kit, conversions, simulator and history", () => {
    estado.data = participante;
    render_();
    expect(screen.getByText("VANT-7X4K9P2M")).toBeTruthy();
    expect(screen.getByText(/35,88/)).toBeTruthy();
    expect(screen.getAllByText(/14,97/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Faltam apenas R\$\s?14,12 para seu primeiro saque/)).toBeTruthy();
    expect(screen.getByText("app.vantapp.com.br/i/7X4K9P2M")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Compartilhar no WhatsApp/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Kit de divulgação/ })).toBeTruthy();
    expect(screen.getByText("128")).toBeTruthy();
    expect(screen.getByText(/não uma promessa de ganho/)).toBeTruthy();
    expect(screen.getByText("Em análise")).toBeTruthy();
    expect(screen.getByText("Em teste")).toBeTruthy();
    expect((screen.getByRole("button", { name: /Solicitar saque/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("01/12: the panel shows the next payment date and the request deadline", () => {
    estado.data = participante;
    render_();
    expect(screen.getByText("10/12/2026")).toBeTruthy();
    expect(screen.getByText(/Peça o saque até 05\/12\/2026/)).toBeTruthy();
  });

  it("the simulator multiplies by the current price of the chosen plan", () => {
    estado.data = participante;
    render_();
    fireEvent.click(screen.getByRole("button", { name: "Anual" }));
    expect(screen.getByText(/1\.012,40/)).toBeTruthy();       // 10 x 101,24
    fireEvent.click(screen.getByRole("button", { name: "Menos" }));
    expect(screen.getByText(/911,16/)).toBeTruthy();          // 9 x 101,24
  });

  it("there is no subscribe or checkout link anywhere in the panel (store rules)", () => {
    estado.data = participante;
    const { container } = render_();
    const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.some((h) => /hotmart|checkout|planos|assinar/.test(h))).toBe(false);
  });

  it("with the minimum reached, the withdrawal asks the Pix key and confirms the whole balance", () => {
    estado.data = { ...participante, saldo: { ...participante.saldo, disponivel: 60 }, falta_para_saque: 0, pode_sacar: true };
    render_();
    fireEvent.click(screen.getByRole("button", { name: /Solicitar saque de/ }));
    fireEvent.change(screen.getByLabelText("Chave Pix"), { target: { value: "123.456.789-09" } });
    fireEvent.click(screen.getByRole("button", { name: "CONTINUAR" }));
    expect(screen.getByText("dia 10/12/2026, por Pix")).toBeTruthy();
    expect(screen.queryByText(/dias úteis/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "CONFIRMAR SAQUE" }));
    expect(pedir).toHaveBeenCalledWith({ tipo: "cpf", chave: "123.456.789-09" }, expect.anything());
  });
});
