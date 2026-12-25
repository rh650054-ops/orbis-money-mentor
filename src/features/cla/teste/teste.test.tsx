/* The make-believe clan (test build): what it does, and that it never talks to the real server. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const real = vi.hoisted(() => ({ chamadas: [] as string[], estado: null as unknown }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (fn: string) => { real.chamadas.push(fn); return Promise.resolve({ data: fn === "cla_estado" ? real.estado : null, error: null }); } } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "rick" }, loading: false }) }));
vi.mock("@/shared/lib/date-utils", async (o) => ({ ...(await o<object>()), getBrazilDate: () => "2026-12-25" })); // the Friday Rick tested
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

import { ClaFaixaFoco, ClaLinhaHome } from "../index";
import { alturas, faixas, janela } from "../lib/guerra";
import ChamarPage from "../routes/chamar-page";
import ChatPage from "../routes/chat-page";
import ClaPage from "../routes/cla-page";
import GuerraPage from "../routes/guerra-page";
import FocoSemanaPage from "../routes/foco-semana-page";
import RankingClasPage from "../routes/ranking-clas-page";
import { aoVivoSchema, chatSchema, guerraSchema, missoesSchema, painelSchema, rankingSchema, type ClaGuerra } from "../types";
import { alguemEscreve, alguemFalta, automatico, comecarTeste, entrarGente, irPara, mundo, sairDoTeste, simular, testeLigado, timeVende, timeVota, vender } from "./simulador";

const brasao = { forma: 0, simb: "touro", cor: "noite", campo: "metade" };
const TOUROS = { nome: "Touros Negros", brasao };
const abrir = (rota: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[rota]}><Routes>
    <Route path="/cla" element={<ClaPage />} /><Route path="/cla/chat" element={<ChatPage />} /><Route path="/cla/guerra" element={<GuerraPage />} /><Route path="/cla/foco" element={<FocoSemanaPage />} /><Route path="/cla/chamar" element={<ChamarPage />} /><Route path="/cla/ranking" element={<RankingClasPage />} />
    <Route path="/" element={<><ClaLinhaHome userId="rick" padrao={null} /><ClaFaixaFoco userId="rick" vendido={500} /></>} />
  </Routes></MemoryRouter></QueryClientProvider>);
const guerra = async () => guerraSchema.parse((await simular("cla_guerra")).data);
const painel = async () => painelSchema.parse((await simular("cla_painel")).data);
beforeEach(() => { real.chamadas = []; real.estado = null; sairDoTeste(); window.scrollTo = vi.fn() as never; });
afterEach(() => { automatico(false); cleanup(); vi.useRealTimers(); });

describe("o mundo do teste", () => {
  it("começa hoje, com o meu clã e 5 pessoas, e 8 clãs no ranking", async () => {
    comecarTeste(TOUROS, true);
    const p = await painel(), r = rankingSchema.parse((await simular("cla_ranking")).data);
    expect([p.hoje, p.cla.nome, p.membros.length]).toEqual(["2026-12-25", "Touros Negros", 5]);
    expect(r).toHaveLength(8);
    expect(r.map((c) => c.total)).toEqual([...r].map((c) => c.total).sort((a, b) => b - a));
    expect(missoesSchema.parse((await simular("cla_missoes")).data).dias_meta).toBe(40);
  });
  it("como no servidor: o total de hoje de cada um aparece só na lista do dia; dia passado, nunca", async () => {
    const lista = async () => aoVivoSchema.parse((await simular("cla_ao_vivo")).data).find((v) => v.user_id === "bia")!.total;
    comecarTeste(TOUROS, true); irPara(6); vender("bia", 777);
    expect(await lista()).toBe(777);
    expect(JSON.stringify((await painel()).membros)).not.toContain("777");
    irPara(1);
    expect(await lista()).toBe(0);
  });
  it("sozinho, a guerra não conta o meu clã; com mais 1, conta", async () => {
    comecarTeste(TOUROS, false); irPara(6); vender("eu", 40);
    expect((await guerra()).clas.some((c) => c.meu)).toBe(false);
    entrarGente();
    expect((await guerra()).clas.find((c) => c.meu)).toMatchObject({ total: 40, membros: 2, posicao: 1 });
  });
  it("a guerra é só o sábado: começa do zero, vence o maior total, domingo mostra o resultado", async () => {
    comecarTeste(TOUROS, true); vender("eu", 500);
    expect((await guerra()).fase).toBe("vespera");
    irPara(6);
    expect((await guerra()).clas.every((c) => c.total === 0)).toBe(true);
    vender("r1", 300); vender("eu", 200); vender("bia", 90);
    expect((await guerra()).clas.slice(0, 2).map((c) => [c.nome, c.total])).toEqual([["Faixa Dupla", 300], ["Touros Negros", 290]]);
    vender("eu", 40); irPara(7);
    const g = await guerra();
    expect([g.fase, g.clas[0]!.nome, g.clas[0]!.total]).toEqual(["fim", "Touros Negros", 330]);
  });
  it("foco cumprido soma uma semana; com alguém faltando, não", async () => {
    comecarTeste(TOUROS, false); entrarGente("bia"); irPara(1);
    await simular("cla_votar", { p_semana: "2026-12-28", p_dias: [2, 3] }); timeVota("2026-12-28"); irPara(1);
    expect(mundo()!.cla!.semanas).toEqual(["2026-12-28"]);
    alguemFalta(true);
    await simular("cla_votar", { p_semana: "2027-01-04", p_dias: [2, 3] }); timeVota("2027-01-04"); irPara(1);
    expect(mundo()!.cla!.semanas).toEqual(["2026-12-28"]);
  });
  it("em dia comum, sozinho só o time vende, pra lista do Foco andar", () => {
    vi.useFakeTimers(); comecarTeste(TOUROS, true); automatico(true);
    vi.advanceTimersByTime(60_000);
    const hoje = mundo()!.vendas.filter((v) => v.dia === "2026-12-25");
    expect(hoje.length).toBeGreaterThan(5);
    expect(hoje.every((v) => v.cla === mundo()!.cla!.id && v.quem !== "eu")).toBe(true);
  });
  it("sozinho: todo mundo vende até a guerra acabar", () => {
    vi.useFakeTimers(); comecarTeste(TOUROS, true); irPara(6); automatico(true);
    vi.advanceTimersByTime(22_000);
    const n = mundo()!.vendas.filter((v) => v.dia === "2026-12-26").length;
    expect(n).toBeGreaterThan(15);
    irPara(7); vi.advanceTimersByTime(10_000);
    expect(mundo()!.vendas.filter((v) => v.dia === "2026-12-27")).toHaveLength(0);
  });
});

describe("a corrida", () => {
  const c = (cla_id: string, total: number, posicao: number, meu = false): ClaGuerra => ({ cla_id, nome: cla_id, brasao, nivel: 1, membros: 4, total, posicao, meu });
  it("mostra 5 carros em volta do meu, cada um numa faixa, na ordem", () => {
    const clas = Array.from({ length: 28 }, (_, i) => c(`c${i}`, 1000 - i * 10, i + 1, i === 12)), j = janela(clas);
    expect(j.map((x) => x.posicao)).toEqual([11, 12, 13, 14, 15]);
    expect(new Set(faixas(clas, j)).size).toBe(5);
    expect(faixas(clas, j)[2]).toBe(2);
    expect(janela(clas.slice(0, 3))).toHaveLength(3);
  });
  it("quem vendeu mais fica na frente, com um vão mesmo no empate", () => {
    const t = alturas([500, 490, 490, 100, 0]);
    expect(t[0]).toBe(1);
    for (let i = 1; i < t.length; i++) expect(t[i - 1]! - t[i]!).toBeGreaterThan(0.1);
    expect(alturas([0, 0, 0, 0, 0]).at(-1)).toBe(0);
  });
});

describe("nas telas", () => {
  it("quem o servidor libera entra no teste pela tela do clã; daí em diante nada vai pro servidor", async () => {
    real.estado = { pode_criar: true, cla: null, aviso: null, convites: [] };
    abrir("/cla");
    fireEvent.click(await screen.findByRole("button", { name: /Testar com time de mentira/ }));
    expect(await screen.findByText("Escolher os dias da semana que vem")).toBeInTheDocument();
    real.chamadas = [];
    fireEvent.click(await screen.findByRole("button", { name: /VENDER E SOMAR/ }));
    await waitFor(() => expect(mundo()!.vendas.at(-1)).toMatchObject({ quem: "eu", valor: 40, dia: "2026-12-25" }));
    fireEvent.click(screen.getByRole("button", { name: /Controle/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Entrar 1 pessoa" }));
    fireEvent.click(screen.getByRole("button", { name: "Time escolhe os dias" }));
    await waitFor(() => expect(mundo()!.cla!.membros).toHaveLength(6));
    expect(real.chamadas.filter((f) => f !== "cla_brasoes")).toEqual([]);
  });
  it("quem não é liberado não vê o teste", async () => {
    real.estado = { pode_criar: false, cla: null, aviso: null, convites: [] };
    abrir("/cla");
    expect(await screen.findByText(/Os primeiros clãs estão em teste/)).toBeInTheDocument();
    expect(screen.queryByText("Testar com time de mentira")).toBeNull();
  });
  it("chamar: a pessoa de mentira aceita e o clã passa a valer", async () => {
    comecarTeste(TOUROS, false);
    abrir("/cla/chamar");
    fireEvent.click((await screen.findAllByRole("button", { name: /Chamar Bia|Bia/ }))[0]!);
    await waitFor(() => expect(mundo()!.cla!.membros.map((m) => m.id)).toEqual(["eu", "bia"]), { timeout: 4500 });
  });
  it("largada, ao vivo com virada, e resultado", async () => {
    comecarTeste(TOUROS, true);
    abrir("/cla/guerra");
    expect(await screen.findByText("8 clãs na largada")).toBeInTheDocument();
    expect(screen.getByText("A definir")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /COMEÇAR A GUERRA/ }));
    expect(await screen.findByText("Guerra ao vivo")).toBeInTheDocument();
    act(() => vender("r1", 60));
    fireEvent.click(screen.getByRole("button", { name: "Eu +R$ 40" }));
    expect(await screen.findByRole("img", { name: "Corrida ao vivo: seu clã está em 2º, com R$ 40" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Eu +R$ 40" }));
    expect(await screen.findByRole("img", { name: "Corrida ao vivo: seu clã está em 1º, com R$ 80" })).toBeInTheDocument();
    act(() => { timeVende(); });
    fireEvent.click(screen.getByRole("button", { name: "Acabar" }));
    expect(await screen.findByText("Seu clã venceu a guerra!")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "COMEÇAR OUTRA SEMANA" }));
    expect(await screen.findByText("faltam 5 dias")).toBeInTheDocument();
  });
  it("no Foco, só o meu clã disputa, também no sábado; quem vende sobe na hora", async () => {
    comecarTeste(TOUROS, true); irPara(6); vender("eu", 40);
    abrir("/");
    expect(await screen.findByText("Você lidera, R$ 540,00 na frente")).toBeInTheDocument();
    expect(screen.getByText("Clã de teste. A venda daqui é de verdade.")).toBeInTheDocument();
    expect(screen.queryByText("Faixa Dupla")).toBeNull();
    act(() => vender("bia", 600));
    expect(await screen.findByText("Bia tá R$ 60,00 na sua frente")).toBeInTheDocument();
    expect(await screen.findByText("Teste · Guerra ao vivo · 1º lugar")).toBeInTheDocument();
  });
  it("sair do teste volta pro clã de verdade", async () => {
    comecarTeste(TOUROS, true); expect(testeLigado()).toBe(true);
    abrir("/cla/ranking");
    fireEvent.click(await screen.findByRole("button", { name: /Controle/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Sair do teste" }));
    await waitFor(() => expect(real.chamadas).toContain("cla_estado"));
    expect(localStorage.getItem("vant_cla_teste_v1")).toBeNull();
  });
});

describe("o chat do teste", () => {
  const chat = async () => chatSchema.parse((await simular("cla_chat")).data);
  const avisos = async () => (await chat()).avisos.map((a) => [a.tipo, a.nome].filter(Boolean).join(" "));
  it("mistura os avisos do jogo: quem saiu, quem bateu a meta, quem entrou e a guerra", async () => {
    comecarTeste(TOUROS, false); entrarGente("bia"); vender("bia", 50);
    expect(await avisos()).toEqual(expect.arrayContaining(["entrou Bia", "saiu Bia", "vespera"]));
    expect(await avisos()).not.toContain("meta Bia");
    vender("bia", 80); expect(await avisos()).toContain("meta Bia");
    irPara(6); expect(await avisos()).toContain("guerra");
    expect((await chat()).avisos.every((a) => Object.keys(a).sort().join() === "em,id,nome,tipo")).toBe(true);
  });
  it("na página do clã o balão conta; eu escrevo, o time responde, e nada vai pro servidor", async () => {
    comecarTeste(TOUROS, true); abrir("/cla");
    fireEvent.click(await screen.findByLabelText("Chat do clã, 3 mensagens novas"));
    expect(await screen.findByText("Boa! Que horas você chega na orla?")).toBeTruthy();
    expect(screen.getByText("Ontem")).toBeTruthy(); expect(screen.getByText("A guerra começa amanhã")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Mensagem pro clã"), { target: { value: "Bom dia, time" } }); fireEvent.click(screen.getByLabelText("Enviar"));
    expect(await screen.findByText("Bom dia, time")).toBeTruthy();
    await waitFor(async () => expect((await chat()).mensagens).toHaveLength(5), { timeout: 4000 });
    await waitFor(async () => expect((await simular("cla_chat_novas")).data).toBe(0));
    expect(real.chamadas.filter((f) => f.startsWith("cla_chat"))).toEqual([]);
  });
  it("bloquear tira a pessoa da conversa e dos avisos; desbloquear traz de volta", async () => {
    comecarTeste(TOUROS, true); vender("bia", 30);
    await simular("cla_chat_bloquear", { p_user: "bia", p_bloquear: true });
    expect([(await chat()).mensagens.map((x) => x.nome), (await avisos()).join()]).toEqual([["Téo"], expect.not.stringContaining("Bia")]);
    for (let i = 0; i < 8; i++) expect(alguemEscreve()).not.toBe("Bia");
    await simular("cla_chat_bloquear", { p_user: "bia", p_bloquear: false });
    expect((await chat()).mensagens.some((x) => x.nome === "Bia")).toBe(true);
  });
  it("teste começado na versão anterior, sem chat guardado, abre igual", async () => {
    comecarTeste(TOUROS, true); delete mundo()!.chat;
    expect((await chat()).mensagens).toHaveLength(3);
  });
});
