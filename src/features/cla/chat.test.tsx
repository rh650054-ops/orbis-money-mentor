/* The clan chat (25/12/2026): messages with game notices, report, block, and nothing shown while the server lacks it. */
import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ respostas: {} as Record<string, unknown>, chamadas: [] as [string, unknown][] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (fn: string, args: unknown) => {
  banco.chamadas.push([fn, args]);
  const r = banco.respostas[fn];
  return Promise.resolve(r instanceof Error ? { data: null, error: r } : { data: r ?? null, error: null });
} } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "eu" }, loading: false }) }));
vi.mock("@/shared/lib/date-utils", async (o) => ({ ...(await o<object>()), getBrazilDate: () => "2027-01-13" }));
const aviso = vi.hoisted(() => vi.fn());
vi.mock("@/shared/hooks/use-toast", () => ({ toast: aviso, useToast: () => ({ toast: aviso }) }));

import { ClaLinhaHome } from "./index";
import { BotaoChat, contaNovas } from "./components/botao-chat";
import { DenunciarNome } from "./components/denunciar-nome";
import { montarChat, rotuloDoDia } from "./lib/chat";
import ChatPage from "./routes/chat-page";
import type { Chat, Mensagem } from "./types";

const brasao = { forma: 0, simb: "aguia", cor: "verde", campo: "metade" };
const msg = (id: number, nome: string, texto: string, em: string, p: Partial<Mensagem> = {}): Mensagem => ({ id, user_id: nome, nome, avatar: null, eu: nome === "eu", denunciada: false, texto, em, ...p });
const CHAT: Chat = {
  mensagens: [msg(1, "Bia", "Já tô no farol", "2027-01-12T11:00:00Z"), msg(2, "Bia", "Movimento bom", "2027-01-13T12:00:00Z"), msg(3, "Bia", "Bora", "2027-01-13T12:01:00Z"), msg(4, "eu", "Chego já", "2027-01-13T12:10:00Z")],
  avisos: [{ id: "saiu:1", tipo: "saiu", nome: "Téo", em: "2027-01-13T12:05:00Z" }, { id: "x", tipo: "novidade", nome: "Téo", em: "2027-01-13T12:06:00Z" }], bloqueados: [],
};
const abrir = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><Routes><Route path="*" element={ui} /></Routes></MemoryRouter></QueryClientProvider>);
const chamou = (fn: string) => banco.chamadas.filter(([f]) => f === fn).map(([, a]) => a);
const falta = Object.assign(new Error("not found"), { code: "PGRST202" });
beforeEach(() => { banco.respostas = { cla_chat: CHAT, cla_chat_novas: 2 }; banco.chamadas = []; aviso.mockClear(); window.scrollTo = vi.fn() as never; });
afterEach(cleanup);

describe("a conversa", () => {
  it("junta mensagens e avisos na ordem do tempo, separa por dia e não repete o nome em seguida", () => {
    expect(montarChat(CHAT, "2027-01-13").map((x) => (x.tipo === "msg" ? `${x.m.texto}${x.seguida ? " (seguida)" : ""}` : x.texto)))
      .toEqual(["Ontem", "Já tô no farol", "Hoje", "Movimento bom", "Bora (seguida)", "Téo saiu pra vender", "Chego já"]);
  });
  it("o dia é o de Brasília: 23h de ontem não vira hoje", () => {
    expect(montarChat({ ...CHAT, avisos: [], mensagens: [msg(1, "Bia", "x", "2027-01-13T02:00:00Z")] }, "2027-01-13")[0]).toMatchObject({ texto: "Ontem" });
    expect(rotuloDoDia("2027-01-08", "2027-01-13")).toBe("sexta, 8 jan");
  });
  it("com a página cheia de mensagens, aviso mais velho que elas fica de fora", () => {
    const cheia = Array.from({ length: 100 }, (_, i) => msg(i + 1, "Bia", `m${i}`, "2027-01-13T12:06:00Z"));
    expect(montarChat({ ...CHAT, mensagens: cheia }, "2027-01-13").some((x) => x.tipo === "aviso")).toBe(false);
  });
});

describe("a tela do chat", () => {
  it("mostra a conversa, marca como vista até a última dos outros e manda mensagem", async () => {
    abrir(<ChatPage />);
    expect(await screen.findByText("Movimento bom")).toBeTruthy();
    expect(screen.getByText("Téo saiu pra vender")).toBeTruthy();
    await waitFor(() => expect(chamou("cla_chat_visto")).toEqual([{ p_ate: 3 }]));
    const campo = screen.getByLabelText("Mensagem pro clã") as HTMLInputElement;
    expect((screen.getByLabelText("Enviar") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(campo, { target: { value: "  Bom dia  " } }); fireEvent.click(screen.getByLabelText("Enviar"));
    await waitFor(() => expect(chamou("cla_chat_enviar")).toEqual([{ p_texto: "Bom dia" }]));
    expect(campo.value).toBe("");
  });
  it("se não deu pra mandar, o texto volta pro campo", async () => {
    banco.respostas.cla_chat_enviar = new Error("chat: calma, espere um minuto pra mandar mais");
    abrir(<ChatPage />);
    const campo = await screen.findByLabelText("Mensagem pro clã") as HTMLInputElement;
    fireEvent.change(campo, { target: { value: "oi" } }); fireEvent.click(screen.getByLabelText("Enviar"));
    await waitFor(() => expect(campo.value).toBe("oi"));
    expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ description: "Calma, espere um minuto pra mandar mais" }));
  });
  it("denuncia a mensagem com o motivo", async () => {
    abrir(<ChatPage />);
    fireEvent.click(await screen.findByLabelText(/^Bia: Movimento bom/));
    fireEvent.click(await screen.findByText("Denunciar mensagem")); fireEvent.click(await screen.findByText("Golpe ou fraude"));
    await waitFor(() => expect(chamou("cla_chat_denunciar")).toEqual([{ p_mensagem: 2, p_motivo: "golpe" }]));
  });
  it("bloqueia a pessoa, e dá pra desbloquear", async () => {
    const { unmount } = abrir(<ChatPage />);
    fireEvent.click(await screen.findByLabelText(/^Bia: Movimento bom/)); fireEvent.click(await screen.findByText("Bloquear Bia"));
    await waitFor(() => expect(chamou("cla_chat_bloquear")).toEqual([{ p_user: "Bia", p_bloquear: true }]));
    unmount(); banco.chamadas = []; banco.respostas.cla_chat = { mensagens: [], avisos: [], bloqueados: [{ user_id: "Bia", nome: "Bia" }] };
    abrir(<ChatPage />); fireEvent.click(await screen.findByText("Desbloquear"));
    await waitFor(() => expect(chamou("cla_chat_bloquear")).toEqual([{ p_user: "Bia", p_bloquear: false }]));
  });
  it("mensagem denunciada não mostra o texto nem abre de novo", async () => {
    banco.respostas.cla_chat = { ...CHAT, avisos: [], mensagens: [msg(1, "Bia", "", "2027-01-13T12:00:00Z", { denunciada: true })] };
    abrir(<ChatPage />);
    expect(await screen.findByText("Você denunciou essa mensagem")).toBeTruthy(); expect(screen.queryByLabelText(/^Bia:/)).toBeNull();
  });
});

describe("onde ele aparece", () => {
  it("o botão da VANT IA não fica em cima do Enviar", () => {
    expect(readFileSync("src/app/layout.tsx", "utf8")).toMatch(/location\.pathname !== "\/cla\/chat"\)? && <FloatingChatButton \/>/);
  });
  it("o balão mostra quantas são novas; sem o chat no servidor, não existe balão", async () => {
    const { unmount } = abrir(<BotaoChat />);
    expect(await screen.findByLabelText("Chat do clã, 2 mensagens novas")).toBeTruthy(); unmount();
    banco.respostas.cla_chat_novas = falta;
    const { container } = abrir(<BotaoChat />);
    await waitFor(() => expect(chamou("cla_chat_novas").length).toBeGreaterThan(1));
    expect(container.querySelectorAll("button").length).toBe(0);
    expect(contaNovas(120)).toBe("99+");
  });
  it("a linha do clã na Home diz quantas mensagens esperam", async () => {
    banco.respostas.cla_estado = { pode_criar: false, aviso: null, convites: [], cla: { id: "c1", nome: "Águias", brasao, nivel: 1, sou_capitao: true, membros: 3, na_rua: 1 } };
    abrir(<ClaLinhaHome userId="eu" padrao={null} />);
    expect(await screen.findByLabelText(/Clã Águias\..*2 no chat/)).toBeTruthy();
  });
  it("nome ofensivo de outro clã: escolhe o clã, o motivo e vai pra equipe", async () => {
    abrir(<DenunciarNome clas={[{ cla_id: "c9", nome: "Faixa Dupla", brasao, nivel: 1, membros: 4, total: 1, hoje: 0, posicao: 1, ontem: 1, meu: false }]} />);
    fireEvent.click(await screen.findByText("Denunciar o nome de um clã")); fireEvent.click(await screen.findByText("Faixa Dupla")); fireEvent.click(await screen.findByText("Ofensivo, ódio ou ameaça"));
    await waitFor(() => expect(chamou("cla_denunciar_nome")).toEqual([{ p_cla: "c9", p_motivo: "ofensivo" }]));
  });
});
