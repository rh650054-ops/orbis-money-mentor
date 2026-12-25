/* Clã, step 1 (25/12/2026): the week, the leagues, the crest and the places where it appears in the app. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ respostas: {} as Record<string, unknown>, chamadas: [] as [string, unknown][] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: (fn: string, args: unknown) => {
    banco.chamadas.push([fn, args]);
    const r = banco.respostas[fn];
    return Promise.resolve(r instanceof Error ? { data: null, error: r } : { data: r ?? null, error: null });
  } },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "eu", email: "eu@exemplo.com" }, loading: false }) }));
vi.mock("@/shared/lib/date-utils", async (o) => ({ ...(await o<object>()), getBrazilDate: () => "2027-01-13" })); // a Wednesday
vi.mock("@/shared/lib/link-externo", async (o) => ({ ...(await o<object>()), abrirLinkExterno: vi.fn() }));
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

import { linkDoSuporte } from "@/features/suporte";
import { abrirLinkExterno } from "@/shared/lib/link-externo";
import { ClaAvisoHome, ClaFaixaFoco, ClaLinhaHome, ClaSelo, ClaSelosProvider } from "./index";
import { fraseDoErro } from "./api/use-cla-mutations";
import { frase, lugares } from "./lib/ao-vivo";
import { desenharBrasao, LISTA_CAMPOS, LISTA_CORES, SIMBOLOS, sortearBrasao } from "./lib/brasao";
import { mensagemConvite } from "./lib/convite";
import { diasNoMes, ligaDe, linhasDaLista, progressoTrilha, proximaLiga } from "./lib/liga";
import { guardarLiga, ligaNova } from "./lib/liga-vista";
import { aindaRepoe, bolasDaSemana, faltasDe, semanaDoFoco, semanaTexto, situacao } from "./lib/semana";
import ClaPage from "./routes/cla-page";
import CriarClaPage from "./routes/criar-page";
import EntrarClaPage from "./routes/entrar-page";
import FocoSemanaPage from "./routes/foco-semana-page";
import RankingClasPage from "./routes/ranking-clas-page";
import type { LinhaRanking, Membro, Painel, Vendedor } from "./types";

const brasao = { forma: 0, simb: "aguia", cor: "verde", campo: "metade" };
const membro = (user_id: string, p: Partial<Membro> = {}): Membro => ({ user_id, nome: user_id, avatar: null, eu: user_id === "eu", capitao: user_id === "eu", entrou_em: "2027-01-01", votou: [1, 2, 3], vendeu: [], na_rua: false, desde: null, ultima_venda: null, avisado: false, ...p });
const DIAS = ["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"];
const painel = (membros: Membro[], pacto = [1, 2, 3]): Painel => ({
  hoje: "2027-01-13", semana: DIAS[0]!, total: 1800, meu_hoje: 180, membros, chamados: [],
  cla: { id: "c1", nome: "Águias do Farol", brasao, nivel: 1, codigo: "abc1234567", sou_capitao: true, semanas: 1 },
  dias: DIAS.map((dia, i) => ({ dia, votos: pacto.includes(i + 1) ? membros.length : 0, membros: membros.length, no_pacto: pacto.includes(i + 1) })),
});
const linha = (nome: string, total: number, posicao: number, meu = false): LinhaRanking => ({ cla_id: nome, nome, brasao, nivel: 1, membros: 5, total, hoje: 100, posicao, ontem: posicao, meu });
const RANKING = [linha("Faixa Dupla", 11_360, 1), linha("Hora do Rush", 9_020, 2), linha("Águias do Farol", 8_940, 3, true), linha("Giro Certo", 6_100, 4)];
const estado = (p: object = {}) => ({ pode_criar: false, cla: null, aviso: null, convites: [], ...p });
const vende = (nome: string, total: number): Vendedor => ({ user_id: nome, nome, avatar: null, eu: nome === "eu", na_rua: true, total });
const MEU = { id: "c1", nome: "Águias do Farol", brasao, nivel: 1, sou_capitao: true, membros: 5, na_rua: 2 };

const Onde = () => <p data-testid="onde">{useLocation().pathname}</p>;
const abrir = (ui: ReactNode, rota = "/", caminho = "*") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[rota]}><Onde /><Routes><Route path={caminho} element={ui} /><Route path="*" element={null} /></Routes></MemoryRouter>
  </QueryClientProvider>);
beforeEach(() => { banco.respostas = {}; banco.chamadas = []; localStorage.clear(); });
afterEach(cleanup);

describe("semana do clã", () => {
  it("dia cumprido, dia com falta (só a conta, sem nome), hoje, folga e futuro", () => {
    const p = painel([membro("eu", { vendeu: DIAS.slice(0, 3) }), membro("bia", { vendeu: [DIAS[0]!] })], [1, 2, 3, 5]);
    expect(bolasDaSemana(p).map((b) => [b.tipo, b.texto])).toEqual([["feito", undefined], ["faltou", "1/2"], ["hoje", "1/2"], ["folga", undefined], ["futuro", undefined], ["sabado", undefined]]);
  });
  it("sem foco na semana, dia que passou fica vazio, nunca folga; o meu dia escolhido aparece", () => {
    const p = { ...painel([membro("eu", { votou: [4], vendeu: [DIAS[2]!] })], []) };
    expect(bolasDaSemana(p).map((b) => [b.tipo, b.texto])).toEqual([["vazio", undefined], ["vazio", undefined], ["hoje", "1/1"], ["meu", undefined], ["futuro", undefined], ["sabado", undefined]]);
  });
  it("o sábado conta quem saiu", () => {
    expect(bolasDaSemana(painel([membro("eu", { vendeu: ["2027-01-16"] }), membro("bia")])).at(-1)).toEqual({ rotulo: "Sáb", tipo: "sabado", texto: "1/2" });
  });
  it("quem entrou no meio da semana não deve os dias de antes", () => {
    const novo = membro("novo", { entrou_em: "2027-01-13" });
    expect(faltasDe(novo, painel([membro("eu"), novo]))).toBe(0);
  });
  it("um dia extra repõe a falta", () => {
    const faltou = membro("dani", { vendeu: [DIAS[0]!] });
    const p = painel([membro("eu"), faltou], [1, 2]);
    expect(faltasDe(faltou, p)).toBe(1);
    expect(aindaRepoe(faltou, p)).toBe(true);
    expect(faltasDe({ ...faltou, vendeu: [DIAS[0]!, DIAS[2]!] }, p)).toBe(0);
  });
  it("na sexta, o foco já abre na próxima semana", () => {
    expect(semanaDoFoco("2027-01-14")).toBe("2027-01-11");
    expect(semanaDoFoco("2027-01-15")).toBe("2027-01-18");
    expect(semanaDoFoco("2027-01-17")).toBe("2027-01-18");
    expect(semanaTexto("2027-01-11")).toBe("11 jan a 15 jan");
  });
  it("situação de cada um", () => {
    const agora = Date.parse("2027-01-13T18:00:00Z");
    expect(situacao(membro("a", { na_rua: true, ultima_venda: "2027-01-13T17:56:00Z" }), agora)).toBe("vendeu há 4 min");
    expect(situacao(membro("a", { na_rua: true, desde: "2027-01-13T16:10:00Z" }), agora)).toBe("na rua desde 13:10");
    expect(situacao(membro("a"), agora)).toBe("ainda não saiu");
  });
});

describe("ligas e ranking", () => {
  it("a liga sobe pelo valor vendido", () => {
    expect([0, 4_999, 5_000, 15_000, 50_000].map((v) => ligaDe(v).nome)).toEqual(["Bronze", "Bronze", "Platina", "Ouro", "Lenda"]);
    expect(proximaLiga(60_000)).toBeNull();
    expect(progressoTrilha(60_000)).toBe(100);
    expect(progressoTrilha(2_500)).toBeCloseTo(10);
  });
  it("com muitos clãs mostra o meu e os vizinhos; aberto mostra todos", () => {
    const r = Array.from({ length: 28 }, (_, i) => linha(`c${i + 1}`, 30_000 - i * 1000, i + 1, i === 10));
    expect(linhasDaLista(r, false).map((c) => c.posicao)).toEqual([4, 5, 6, 10, 11, 12]);
    expect(linhasDaLista(r, true)).toHaveLength(25);
  });
  it("corrida do dia: a minha venda entra na hora e passa quem estava na frente", () => {
    const l = lugares([vende("Bia", 240), vende("eu", 180), vende("Caio", 90)], 250);
    expect(l.map((v) => [v.pos, v.nome, v.total])).toEqual([[1, "eu", 250], [2, "Bia", 240], [3, "Caio", 90]]);
    expect(lugares([vende("eu", 180)], 0)[0]!.total).toBe(180); // the server is ahead of this screen
  });
  it("a frase diz quanto falta pra quem está na frente, empate e placar zerado", () => {
    const f = (l: Vendedor[]) => frase(lugares(l, 0), (v) => `R$ ${v}`)?.texto;
    expect(f([vende("Bia Souza", 240), vende("eu", 180)])).toBe("Bia tá R$ 60 na sua frente");
    expect(f([vende("Bia", 100), vende("eu", 180)])).toBe("Você lidera, R$ 80 na frente");
    expect(f([vende("Bia", 180), vende("eu", 180)])).toContain("empatado");
    expect(f([vende("Bia", 0), vende("eu", 0)])).toContain("Ninguém vendeu");
    expect(f([vende("eu", 10)])).toBeUndefined();
  });
  it("festa de liga: não toca na primeira visita, toca uma vez ao subir, nunca ao descer", () => {
    expect(ligaNova("c", "2027-01", 4_000)).toBeNull();
    expect(ligaNova("c", "2027-01", 5_200)).toBe(1);
    guardarLiga("c", "2027-01", 1);
    expect(ligaNova("c", "2027-01", 5_300)).toBeNull();
    expect(ligaNova("c", "2027-01", 4_000)).toBeNull();
  });
  it("dias que faltam no mês, contando hoje", () => { expect([diasNoMes("2027-01-31"), diasNoMes("2027-02-01")]).toEqual([1, 28]); });
});

describe("brasão", () => {
  it("são 24 emblemas, 4 molduras, 10 cores e 6 campos; valor desconhecido vira o padrão, nunca marcação", () => {
    expect([SIMBOLOS.length, LISTA_CORES.length, LISTA_CAMPOS.length]).toEqual([24, 10, 6]);
    const d = desenharBrasao({ forma: 99, simb: "<script>", cor: '"x', campo: "y" }, "a");
    expect(d.miolo).toBe(desenharBrasao(brasao, "a").miolo);
  });
  it("as listas do app são as mesmas que o banco aceita", async () => {
    const { readFileSync } = await import("node:fs");
    const sql = readFileSync("supabase/migrations/20261225120000_cla_comeco.sql", "utf8");
    const lista = (campo: string) => new RegExp(`'${campo}' = any \\(array\\[([^\\]]*)`).exec(sql)![1]!.replace(/'/g, "").split(",").sort();
    expect([lista("simb"), lista("cor"), lista("campo")]).toEqual([[...SIMBOLOS].sort(), [...LISTA_CORES].sort(), [...LISTA_CAMPOS].sort()]);
  });
  it("sortear dá sempre um brasão válido", () => { expect(sortearBrasao(() => 0.999)).toMatchObject({ forma: 3, simb: SIMBOLOS.at(-1) }); });
});

describe("escolher os dias (bug achado pelo Rick na versão 53, 25/12)", () => {
  const so = (votou: number[] | null, hoje = "2027-01-15") => ({ ...painel([membro("eu", { votou })], []), hoje });
  it("sozinho no clã também escolhe: os dias da semana abrem o foco", async () => {
    banco.respostas.cla_estado = estado({ cla: { ...MEU, membros: 1 } });
    banco.respostas.cla_painel = so(null, "2027-01-13");
    abrir(<ClaPage />, "/cla", "/cla");
    fireEvent.click(await screen.findByRole("button", { name: /Escolher meus dias/ }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/cla/foco");
  });
  it("na sexta, a tela do clã lê o voto da semana que vem, não o desta", async () => {
    banco.respostas.cla_estado = estado({ cla: { ...MEU, membros: 1 } });
    banco.respostas.cla_painel = so([1, 3]);
    abrir(<ClaPage />, "/cla", "/cla");
    expect(await screen.findByText("Semana que vem: Seg · Qua")).toBeInTheDocument();
    expect(banco.chamadas).toContainEqual(["cla_painel", { p_semana: "2027-01-18" }]);
  });
  it("sem escolher nada não confirma; escolhendo, grava", async () => {
    banco.respostas.cla_painel = so(null, "2027-01-13");
    abrir(<FocoSemanaPage />, "/cla/foco");
    expect(await screen.findByRole("button", { name: "ESCOLHA SEUS DIAS" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /^Sex/ }));
    fireEvent.click(screen.getByRole("button", { name: "CONFIRMAR MEU DIA" }));
    await waitFor(() => expect(banco.chamadas).toContainEqual(["cla_votar", { p_semana: DIAS[0], p_dias: [5] }]));
  });
});

describe("Home, Foco e nome no ranking", () => {
  const hoje = <p>Competição de hoje</p>;
  it("clãs desligados ou sem função no banco: a linha da Home fica como sempre foi", async () => {
    abrir(<ClaLinhaHome userId="eu" padrao={hoje} />);
    await waitFor(() => expect(banco.chamadas).toHaveLength(1));
    expect(screen.getByText("Competição de hoje")).toBeInTheDocument();
    cleanup();
    banco.respostas.cla_estado = Object.assign(new Error("not found"), { code: "PGRST202" });
    abrir(<ClaLinhaHome userId="eu" padrao={hoje} />);
    expect(await screen.findByText("Competição de hoje")).toBeInTheDocument();
  });
  it("ligado, quem ainda não pode criar vê a mesma chamada com cadeado, e o toque abre a página", async () => {
    banco.respostas.cla_estado = estado();
    abrir(<ClaLinhaHome userId="eu" padrao={hoje} />);
    const linhaClas = await screen.findByRole("button", { name: /Crie seu clã e chame seu time/ });
    expect(screen.queryByText("Competição de hoje")).toBeNull();
    expect(linhaClas.querySelector(".lucide-lock")).not.toBeNull();
    fireEvent.click(linhaClas);
    expect(screen.getByTestId("onde")).toHaveTextContent("/cla");
  });
  it("trancado: não abre a criação, só o WhatsApp da VANT com a mensagem pronta", async () => {
    banco.respostas.cla_estado = estado();
    abrir(<ClaPage />, "/cla", "/cla");
    fireEvent.click(await screen.findByRole("button", { name: "CRIAR MEU CLÃ" }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/cla");
    expect(screen.getByText("Quer ser capitão?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chamar no WhatsApp" }));
    const url = vi.mocked(abrirLinkExterno).mock.calls[0]![0];
    expect(url).toBe(linkDoSuporte("Quero ser capitão de um clã, meu e-mail na VANT é eu@exemplo.com"));
    expect(banco.chamadas.some(([fn]) => fn === "cla_criar")).toBe(false);
  });
  it("liberado: o mesmo botão abre a criação", async () => {
    banco.respostas.cla_estado = estado({ pode_criar: true });
    abrir(<ClaPage />, "/cla", "/cla");
    fireEvent.click(await screen.findByRole("button", { name: "CRIAR MEU CLÃ" }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/cla/novo");
  });
  it("com clã: brasão e nome no lugar, e o toque abre o clã", async () => {
    banco.respostas.cla_estado = estado({ cla: MEU });
    banco.respostas.cla_ranking = RANKING;
    abrir(<ClaLinhaHome userId="eu" padrao={hoje} />);
    fireEvent.click(await screen.findByRole("button", { name: "Clã Águias do Farol. 2 na rua agora · 3º no mês" }));
    expect(screen.queryByText("Competição de hoje")).toBeNull();
    expect(screen.getByTestId("onde")).toHaveTextContent("/cla");
  });
  it("convite: aceitar manda pro banco e abre o clã; avisa o que o clã vai ver", async () => {
    banco.respostas.cla_estado = estado({ convites: [{ id: "k1", nome: "Águias", brasao, nivel: 1, por: "Alan", membros: 1 }] });
    abrir(<ClaAvisoHome userId="eu" />);
    expect(await screen.findByText("Alan te chamou pro clã Águias")).toBeInTheDocument();
    expect(screen.getByText(/O clã vê quanto você vendeu hoje. Com só 2/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ENTRAR NO CLÃ" }));
    await waitFor(() => expect(screen.getByTestId("onde")).toHaveTextContent("/cla"));
    expect(banco.chamadas).toContainEqual(["cla_responder", { p_convite: "k1", p_aceita: true }]);
  });
  it("Foco: a disputa do dia é só dentro do clã, com a minha venda na hora", async () => {
    banco.respostas.cla_estado = estado({ cla: MEU });
    banco.respostas.cla_ao_vivo = [vende("Bia", 240), vende("eu", 180), vende("Caio", 0)];
    const qc = new QueryClient();
    const ui = (v: number) => <QueryClientProvider client={qc}><MemoryRouter><ClaFaixaFoco userId="eu" vendido={v} /></MemoryRouter></QueryClientProvider>;
    const { rerender } = render(ui(180));
    expect(await screen.findByText("Bia tá R$ 60,00 na sua frente")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((x) => x.textContent)).toEqual([expect.stringContaining("Bia"), expect.stringContaining("Você"), expect.stringContaining("Caio")]);
    rerender(ui(280));
    expect(screen.getByText("Você lidera, R$ 40,00 na frente")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Você");
  });
  it("Foco com 8 no clã: 3 linhas (líder, quem está na frente e eu), e 'ver os 8' abre todo mundo", async () => {
    banco.respostas.cla_estado = estado({ cla: { ...MEU, membros: 8 } });
    banco.respostas.cla_ao_vivo = [800, 700, 600, 500, 400, 300, 200].map((v, i) => vende(`Pessoa${i + 1}`, v)).concat(vende("eu", 350));
    abrir(<ClaFaixaFoco userId="eu" vendido={0} />);
    fireEvent.click(await screen.findByRole("button", { name: /ver os 8/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: /ver menos/ }));
    expect(screen.getAllByRole("listitem").map((x) => x.textContent)).toEqual([expect.stringMatching(/^1.*Pessoa1/), expect.stringMatching(/^5.*Pessoa5/), expect.stringMatching(/^6.*Você/)]);
    fireEvent.click(screen.getByRole("button", { name: "Abrir o clã Águias do Farol" }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/cla");
  });
  it("Foco: banco sem a lista ainda, ou sozinho no clã, nada aparece", async () => {
    banco.respostas.cla_estado = estado({ cla: MEU });
    banco.respostas.cla_ao_vivo = Object.assign(new Error("not found"), { code: "PGRST202" });
    abrir(<ClaFaixaFoco userId="eu" vendido={0} />);
    await waitFor(() => expect(banco.chamadas).toHaveLength(2));
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("Foco sem clã: nada aparece", async () => {
    banco.respostas.cla_estado = estado();
    abrir(<ClaFaixaFoco userId="eu" vendido={0} />);
    await waitFor(() => expect(banco.chamadas).toHaveLength(1));
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("brasão pequeno só ao lado de quem tem clã, com uma leitura só pra lista toda", async () => {
    banco.respostas.cla_brasoes = [{ user_id: "a", nome: "Águias", brasao, nivel: 1 }];
    abrir(<ClaSelosProvider ids={["a", "b"]}><p>a<ClaSelo userId="a" /></p><p data-testid="b">b<ClaSelo userId="b" /></p></ClaSelosProvider>);
    expect(await screen.findByRole("img", { name: "Brasão do clã Águias" })).toBeInTheDocument();
    expect(screen.getByTestId("b").innerHTML).toBe("b");
    expect(banco.chamadas).toHaveLength(1);
  });
});

describe("telas", () => {
  it("meu clã: total, quem está na rua, o valor de hoje de cada um, e chamar quem não saiu", async () => {
    banco.respostas.cla_estado = estado({ cla: MEU });
    banco.respostas.cla_painel = painel([membro("eu", { na_rua: true, vendeu: DIAS.slice(0, 3) }), membro("Bia", { na_rua: true, vendeu: DIAS.slice(0, 3) }), membro("Caio", { votou: null })]);
    banco.respostas.cla_ranking = RANKING;
    banco.respostas.cla_ao_vivo = [vende("Bia", 240), vende("eu", 180), vende("Caio", 0)];
    abrir(<ClaPage />, "/cla");
    expect(await screen.findByText("R$ 1.800")).toBeInTheDocument();
    expect(screen.getByText("2 na rua agora")).toBeInTheDocument();
    expect(screen.getByText("R$ 180")).toBeInTheDocument();
    expect(await screen.findByText("R$ 240")).toBeInTheDocument();
    expect(screen.getByText("Falta 1 pessoa escolher os dias")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chamar Caio" }));
    await waitFor(() => expect(banco.chamadas).toContainEqual(["cla_cutucar", { p_user: "Caio" }]));
    fireEvent.click(screen.getByRole("button", { name: /Ranking de janeiro/ }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/cla/ranking");
  });
  it("sem a lista ao vivo no banco, o valor dos outros não aparece; a moldura e a Arena X1 ficam em Gerir", async () => {
    banco.respostas.cla_estado = estado({ cla: MEU });
    banco.respostas.cla_painel = painel([membro("eu", { vendeu: DIAS.slice(0, 3) }), membro("Bia", { vendeu: DIAS.slice(0, 3) })]);
    banco.respostas.cla_ao_vivo = Object.assign(new Error("not found"), { code: "PGRST202" });
    abrir(<ClaPage />, "/cla");
    expect(await screen.findByText("R$ 180")).toBeInTheDocument();
    expect(screen.getAllByText(/^R\$/)).toHaveLength(2);
    expect(screen.queryByText(/Arena X1/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Gerir" }));
    expect(await screen.findByText("Arena X1 e Competições")).toBeInTheDocument();
    expect(screen.getByText(/semana de foco cumprida/)).toBeInTheDocument();
  });
  it("criar: nome curto trava, e o erro do banco aparece sem fechar a tela", async () => {
    banco.respostas.cla_estado = estado({ pode_criar: true });
    abrir(<CriarClaPage />, "/cla/novo");
    expect(await screen.findByRole("button", { name: /ESCOLHA O NOME/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Leão" }));
    fireEvent.change(screen.getByLabelText("NOME DO CLÃ"), { target: { value: "Águias do Farol" } });
    banco.respostas.cla_criar = new Error("nome: já existe um clã com esse nome");
    fireEvent.click(screen.getByRole("button", { name: "CRIAR CLÃ" }));
    await waitFor(() => expect(banco.chamadas).toContainEqual(["cla_criar", { p_nome: "Águias do Farol", p_brasao: { ...brasao, simb: "leao" } }]));
    banco.respostas.cla_criar = "novo";
    await waitFor(() => expect(screen.getByRole("button", { name: "CRIAR CLÃ" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "CRIAR CLÃ" }));
    expect(await screen.findByText("Nasceu mais um clã")).toBeInTheDocument();
  });
  it("quem não foi liberado não abre a tela de criar", async () => {
    banco.respostas.cla_estado = estado();
    abrir(<CriarClaPage />, "/cla/novo", "/cla/novo");
    await waitFor(() => expect(screen.getByTestId("onde").textContent).toBe("/cla"));
  });
  it("foco da semana: dia que já começou fica travado; o voto muda o placar antes de confirmar", async () => {
    const p = painel([membro("eu", { votou: [] }), membro("Bia"), membro("Caio")], []);
    p.dias[3] = { ...p.dias[3]!, votos: 1 };
    banco.respostas.cla_painel = p;
    abrir(<FocoSemanaPage />, "/cla/foco");
    expect(await screen.findByRole("button", { name: /^Qua/ })).toBeDisabled();
    const qui = screen.getByRole("button", { name: "Qui, 1 voto" });
    fireEvent.click(qui);
    expect(screen.getByRole("button", { name: "Qui, 2 votos, no foco da semana" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /CONFIRMAR MEU DIA/ }));
    await waitFor(() => expect(banco.chamadas).toContainEqual(["cla_votar", { p_semana: "2027-01-11", p_dias: [4] }]));
  });
  it("ranking do mês: posição, próximo alvo e missões", async () => {
    banco.respostas.cla_ranking = RANKING;
    banco.respostas.cla_missoes = { todos_na_rua: "2027-01-12", pactos: 1, dias_rua: 40, dias_meta: 40 };
    abrir(<RankingClasPage />, "/cla/ranking");
    expect((await screen.findAllByText("Liga Platina")).length).toBeGreaterThan(0);
    expect(screen.getByText("PRÓXIMO ALVO · ULTRAPASSAGEM")).toBeInTheDocument();
    expect(screen.getByText("R$ 80")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: /Missões de janeiro/ }));
    expect(screen.getByText("Cumprir 3 focos da semana")).toBeInTheDocument();
    expect(screen.getByText("2 de 3")).toBeInTheDocument();
  });
  it("link: entra; e quem já tem clã vê o motivo em vez do botão", async () => {
    banco.respostas.cla_estado = estado();
    banco.respostas.cla_por_codigo = { id: "c9", nome: "Hora do Rush", brasao, nivel: 1, membros: 3, capitao: "Ana" };
    abrir(<EntrarClaPage />, "/cla/entrar/abc1234567", "/cla/entrar/:codigo");
    fireEvent.click(await screen.findByRole("button", { name: "ENTRAR NO CLÃ" }));
    await waitFor(() => expect(banco.chamadas).toContainEqual(["cla_entrar_codigo", { p_codigo: "abc1234567" }]));
    cleanup();
    banco.respostas.cla_estado = estado({ cla: MEU });
    abrir(<EntrarClaPage />, "/cla/entrar/abc1234567", "/cla/entrar/:codigo");
    expect(await screen.findByText(/Pra trocar, saia dele antes/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "ENTRAR NO CLÃ" })).toBeNull();
  });
  it("mensagem do convite e frase de erro", () => {
    expect(mensagemConvite("Águias", "abc", "https://x.y")).toContain("https://x.y/cla/entrar/abc");
    expect(fraseDoErro("convite: o clã já tem 8 pessoas")).toBe("O clã já tem 8 pessoas");
    expect(fraseDoErro("Failed to fetch")).toBe("Sem conexão agora. Tente de novo.");
  });
});
