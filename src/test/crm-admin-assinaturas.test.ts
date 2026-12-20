/* CRM Admin · "Assinaturas" section (16/12/2026, Rick). The section is plain browser JS under
   public/, so the tests run the real files inside jsdom: the Admin core (crm-admin.js) and the
   section (crm-admin-assinaturas.js), with a fake Supabase client that answers the RPCs. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ler = (arquivo: string) => readFileSync(resolve(__dirname, "../../public", arquivo), "utf8");
const nucleo = ler("crm-admin.js");
const secao = ler("crm-admin-assinaturas.js");
const pagina = ler("crm.html");

type Linha = { cartao: number; nome?: string | null; whatsapp?: string | null; situacao: string; venceu?: string | null; ultima_venda?: string | null; responsavel?: string | null; responsavel_nome?: string | null };
type Closer = { user_id: string; nome: string };
type Puras = {
  pct: (parte: unknown, todo: unknown) => number | null;
  diaMes: (v: unknown) => string;
  rotulo: (r: Linha, agora: number) => [string, string];
  repartir: (lista: Linha[], closers: Closer[]) => { cartao: number; para: string }[];
  porCloser: (passos: { cartao: number; para: string }[], closers: Closer[]) => { nome: string; n: number }[];
  nomes: (closers: Closer[]) => string;
  telefoneOk: (tel: unknown) => boolean;
  mesDe: (em: unknown) => string;
  gruposDoMes: (d: Record<string, unknown> | null) => null | { mes: string; soma: number; grupos: { id: string; n: number; pct: number; texto: string }[] };
};
const bloco = secao.slice(secao.indexOf("// <puras>"), secao.indexOf("// </puras>"));
const P = new Function(`${bloco}; return { pct, diaMes, rotulo, repartir, porCloser, nomes, telefoneOk, mesDe, gruposDoMes };`)() as Puras;

const YAN: Closer = { user_id: "u-yan", nome: "Yan" };
const PAULO: Closer = { user_id: "u-paulo", nome: "Paulo" };
const AGORA = Date.parse("2026-12-16T12:00:00Z");
const ha = (dias: number) => new Date(AGORA - dias * 864e5).toISOString();

describe("CRM Admin · Assinaturas: rules", () => {
  it("cancellation rate never divides by zero", () => {
    expect(P.pct(38, 100)).toBe(38);
    expect(P.pct(1, 3)).toBe(33);
    expect(P.pct(5, 0)).toBeNull();
    expect(P.pct(null, null)).toBeNull();
  });

  it("5 cards and 2 closers give 3 and 2, in turns; whoever has an owner stays", () => {
    const lista: Linha[] = [1, 2, 3, 4, 5].map((cartao) => ({ cartao, situacao: "saiu" }));
    lista.splice(2, 0, { cartao: 99, situacao: "saiu", responsavel: "u-paulo" });
    const passos = P.repartir(lista, [YAN, PAULO]);
    expect(passos).toEqual([
      { cartao: 1, para: "u-yan" }, { cartao: 2, para: "u-paulo" }, { cartao: 3, para: "u-yan" },
      { cartao: 4, para: "u-paulo" }, { cartao: 5, para: "u-yan" },
    ]);
    expect(P.porCloser(passos, [YAN, PAULO])).toEqual([{ nome: "Yan", n: 3 }, { nome: "Paulo", n: 2 }]);
    // running it again after everyone has an owner changes nothing
    const depois = lista.map((r) => ({ ...r, responsavel: r.responsavel ?? "u-yan" }));
    expect(P.repartir(depois, [YAN, PAULO])).toEqual([]);
    expect(P.repartir(lista, [])).toEqual([]);
  });

  it("each row says what happened in plain words", () => {
    expect(P.rotulo({ cartao: 1, situacao: "aguardando", venceu: ha(2) }, AGORA)).toEqual(["warn", "Aguardando pagamento"]);
    expect(P.rotulo({ cartao: 1, situacao: "saiu", venceu: ha(0.2) }, AGORA)).toEqual(["bad", "Saiu hoje"]);
    expect(P.rotulo({ cartao: 1, situacao: "saiu", venceu: ha(1.5) }, AGORA)).toEqual(["bad", "Saiu há 1 dia"]);
    expect(P.rotulo({ cartao: 1, situacao: "saiu", venceu: ha(12) }, AGORA)).toEqual(["bad", "Saiu há 12 dias"]);
    expect(P.rotulo({ cartao: 1, situacao: "saiu", venceu: "2026-12-29T12:00:00Z" }, AGORA)).toEqual(["warn", "Cancelou · acesso até 29/12"]);
    expect(P.rotulo({ cartao: 1, situacao: "saiu", venceu: null }, AGORA)).toEqual(["bad", "Saiu"]);
  });

  it("dates are read on the Brasília clock; names and phones are safe to show", () => {
    expect(P.diaMes("2026-12-09")).toBe("09/12");
    expect(P.diaMes("2026-12-10T01:30:00Z")).toBe("09/12"); // 22:30 of the 9th in Brasília
    expect(P.diaMes(null)).toBe("—");
    expect(P.nomes([YAN, PAULO])).toBe("Yan e Paulo");
    expect(P.nomes([YAN])).toBe("Yan");
    expect(P.telefoneOk("(11) 99999-0000")).toBe(true);
    expect(P.telefoneOk("5511999990000")).toBe(true);
    expect(P.telefoneOk("9999-0000")).toBe(false);
    expect(P.telefoneOk(null)).toBe(false);
  });
});

describe("CRM Admin · Assinaturas: the month", () => {
  it("the four groups add up to the total and to 100% of the bar", () => {
    const m = P.gruposDoMes({ em: "2026-12-16T10:00:00Z", mes_pagaram: 47, mes_a_vencer: 31, aguardando: 5, mes_depois: 4 });
    expect(m?.mes).toBe("dezembro");
    expect(m?.soma).toBe(87);
    expect(m?.grupos.map((g) => [g.id, g.n])).toEqual([["pagou", 47], ["a_vencer", 31], ["aguardando", 5], ["depois", 4]]);
    expect(m?.grupos.reduce((t, g) => t + g.pct, 0)).toBeCloseTo(100, 6);
  });
  it("no month numbers from the database (older function) means no bar, never NaN", () => {
    expect(P.gruposDoMes({ total: 87, aguardando: 5 })).toBeNull();
    expect(P.gruposDoMes(null)).toBeNull();
    expect(P.gruposDoMes({ mes_pagaram: 0, mes_a_vencer: 0, aguardando: 0, mes_depois: 0 })?.grupos.every((g) => g.pct === 0)).toBe(true);
  });
  it("the month is the one on the Brasília clock", () => {
    expect(P.mesDe("2027-01-01T02:30:00Z")).toBe("dezembro"); // 23:30 of 31/12 in Brasília
    expect(P.mesDe("2027-01-01T03:00:00Z")).toBe("janeiro");
  });
});

const RESUMO = {
  em: "2026-12-16T09:57:00Z", total: 87, em_dia: 82, aguardando: 5, vencem_7d: 16, vencem_15d: 33,
  base_30d: 100, sairam_30d: 38, entraram_30d: 26, entraram_ativas: 25, pagamentos_30d: 95, recebido_30d: 3417.35,
  mes_pagaram: 47, mes_pagaram_novas: 14, mes_a_vencer: 31, mes_depois: 4, mes_pagamentos: 56, mes_recebido: 1834.54,
  apple_producao: 0, abertos: 100, nunca_chamados: 12, nunca_sairam: 10, nunca_aguardando: 2, nunca_sem_dono: 11,
  ultima_acao: "2026-11-16T15:46:00Z", closers: [YAN, PAULO],
  lista: [
    { cartao: 1, nome: "Vendedora <img src=x onerror=alert(1)>", whatsapp: "(11) 99999-0000", situacao: "aguardando", venceu: "2026-12-14T12:00:00Z", ultima_venda: "2026-12-10", responsavel: null },
    { cartao: 2, nome: null, whatsapp: "9999", situacao: "saiu", venceu: "2026-12-01T12:00:00Z", ultima_venda: null, responsavel: null },
    { cartao: 3, nome: "Com Dono", whatsapp: null, situacao: "saiu", venceu: "2026-11-30T12:00:00Z", ultima_venda: "2026-11-20", responsavel: "u-paulo", responsavel_nome: "Paulo" },
    ...Array.from({ length: 9 }, (_, i) => ({ cartao: 10 + i, nome: `Pessoa ${i + 1}`, whatsapp: "11988887777", situacao: "saiu", venceu: "2026-11-20T12:00:00Z", ultima_venda: "2026-11-01", responsavel: null })),
  ] as Linha[],
};

type Resposta = { data: unknown; error: { message: string } | null };
const subir = (responder: (nome: string, args?: Record<string, unknown>) => Resposta) => {
  document.body.innerHTML = `<button id="btAtualizar"></button><button data-tab="esteiras"></button>
    <div id="p-esteiras"><div class="box" id="caixa-perdido"><div data-drop="perdido/saiu"></div></div></div>
    <div id="p-admin"></div><div id="toast"></div>`;
  delete (window as unknown as { CRMAdmin?: unknown }).CRMAdmin;
  new Function(nucleo)();
  const adm = (window as unknown as { CRMAdmin: { secao: (id: string, def: object) => void; iniciar: (ctx: object) => void } }).CRMAdmin;
  adm.secao("clientes", { titulo: "Clientes", ordem: 10, render: (el: HTMLElement) => { el.textContent = "clientes"; } });
  adm.secao("denuncias", { titulo: "Denúncias", ordem: 15, render: (el: HTMLElement) => { el.textContent = "denuncias"; } });
  new Function(secao)();
  const rpc = vi.fn(async (nome: string, args?: Record<string, unknown>) => responder(nome, args));
  adm.iniciar({ sb: { rpc } });
  return rpc;
};
const abrir = async () => {
  document.querySelector<HTMLButtonElement>('[data-adm-secao="assinaturas"]')?.click();
  await vi.waitFor(() => expect(document.getElementById("adm-corpo")?.textContent).not.toContain("Carregando"));
  return document.getElementById("adm-corpo") as HTMLElement;
};

describe("CRM Admin · Assinaturas: the screen", () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it("enters the Admin menu between Clientes and Denúncias, and removes nothing", async () => {
    subir(() => ({ data: RESUMO, error: null }));
    const menu = [...document.querySelectorAll("[data-adm-secao]")].map((b) => b.textContent);
    expect(menu).toEqual(["Clientes", "Assinaturas", "Denúncias"]);
    expect(pagina).toContain('<script src="/crm-admin-assinaturas.js?v=3" defer></script>');
    for (const outro of ["clientes", "demo", "x1", "competicoes", "cofre", "antitrapaca", "config", "denuncias", "reembolsos"]) {
      expect(pagina).toContain(`/crm-admin-${outro}.js`);
    }
    expect(pagina.indexOf("/crm-admin.js")).toBeLessThan(pagina.indexOf("/crm-admin-assinaturas.js"));
    expect(secao).not.toMatch(/\son[a-z]+\s*=\s*["']/); // the site's CSP forbids inline handlers
  });

  it("shows the numbers of the RPC and the list, 10 rows at a time", async () => {
    const rpc = subir(() => ({ data: RESUMO, error: null }));
    const corpo = await abrir();
    expect(rpc).toHaveBeenCalledWith("admin_assinaturas_resumo");
    const texto = corpo.textContent ?? "";
    expect(corpo.querySelector(".grana .big")?.textContent).toBe("87");
    expect(texto).toContain("82 em dia · 5 aguardando pagamento");
    expect(texto).toMatch(/R\$\s3\.417,35 recebidos nos últimos 30 dias \(95 pagamentos\)/);
    expect(texto).toContain("33 em 15 dias");
    expect(texto).toContain("de 100 que estavam ativas");
    expect(texto).toContain("38%");
    expect(texto).toContain("62% ficaram");
    expect(texto).toContain("25 seguem ativas");
    expect(texto).not.toContain("App Store"); // no Production subscription at Apple yet
    expect(texto).toContain("12 pessoas nunca foram chamadas");
    expect(texto).toContain("10 saíram e 2 estão com o pagamento atrasado");
    expect(texto).toContain("foi em 16/11");
    expect(corpo.querySelectorAll(".tabela tr")).toHaveLength(11); // header + 10
    expect(texto).toContain("Mostrando 10 de 12");
    corpo.querySelector<HTMLButtonElement>("[data-ass-tudo]")?.click();
    expect(corpo.querySelectorAll(".tabela tr")).toHaveLength(13);
    expect(rpc).toHaveBeenCalledTimes(1); // showing all rows does not query again
  });

  it("the name of who left or stopped paying opens his card, where the results are (Rick, 20/12)", async () => {
    subir(() => ({ data: RESUMO, error: null }));
    const abrirFichaDoCartao = vi.fn();
    (window as unknown as { abrirFichaDoCartao?: unknown }).abrirFichaDoCartao = abrirFichaDoCartao;
    const corpo = await abrir();
    const nomes = corpo.querySelectorAll<HTMLButtonElement>("[data-ass-ficha]");
    expect(nomes).toHaveLength(10);                       // every row shown, including the one without a name
    expect(nomes[1]?.textContent).toBe("(sem nome)");
    nomes[2]?.click();
    expect(abrirFichaDoCartao).toHaveBeenCalledWith(3, "Com Dono");
    nomes[0]?.click();                                     // a hostile name travels as text, never as markup
    expect(abrirFichaDoCartao).toHaveBeenLastCalledWith(1, "Vendedora <img src=x onerror=alert(1)>");
    expect(corpo.querySelector("img")).toBeNull();
    // the WhatsApp button of the row is still there, untouched
    expect(corpo.querySelectorAll(".tabela a.btn.win").length).toBeGreaterThan(0);
    // without the CRM script on the page the click does nothing instead of breaking
    delete (window as unknown as { abrirFichaDoCartao?: unknown }).abrirFichaDoCartao;
    expect(() => nomes[2]?.click()).not.toThrow();
  });

  it("says who already paid this month, who is still due and who is late (Rick, 16/12)", async () => {
    subir(() => ({ data: RESUMO, error: null }));
    const corpo = await abrir();
    const mes = corpo.querySelector("[data-ass-mes]");
    expect(mes?.textContent).toContain("Dezembro · quem já pagou");
    expect(mes?.textContent).toContain("de 87 assinaturas já pagaram em dezembro · 33 renovações e 14 novas");
    expect(mes?.textContent).toMatch(/R\$\s1\.834,54 recebidos no mês/);
    const legenda = (id: string) => mes?.querySelector(`[data-ass-grupo="${id}"]`)?.textContent?.trim();
    expect(legenda("pagou")).toBe("47 já pagaram");
    expect(legenda("a_vencer")).toBe("31 ainda vencem em dezembro");
    expect(legenda("aguardando")).toBe("5 aguardando pagamento");
    expect(legenda("depois")).toBe("4 só vencem depois");
    const barra = [...(mes?.querySelectorAll<HTMLElement>('[role="img"] span') ?? [])].map((x) => parseFloat(x.style.width));
    expect(barra).toHaveLength(4);
    expect(barra.reduce((t, x) => t + x, 0)).toBeCloseTo(100, 1);
    expect(barra[0]).toBeCloseTo((47 / 87) * 100, 1);
    // everything that was on the screen before is still there
    expect(corpo.querySelector(".grana .big")?.textContent).toBe("87");
    expect(corpo.querySelectorAll(".gline .gcell")).toHaveLength(4);
    expect(corpo.textContent).toContain("82 em dia · 5 aguardando pagamento");
  });

  it("with the database still on the first version of the function, the section opens without the month bar", async () => {
    const { mes_pagaram: _a, mes_pagaram_novas: _b, mes_a_vencer: _c, mes_depois: _d, mes_pagamentos: _e, mes_recebido: _f, ...antigo } = RESUMO;
    subir(() => ({ data: antigo, error: null }));
    const corpo = await abrir();
    expect(corpo.querySelector("[data-ass-mes]")).toBeNull();
    expect(corpo.querySelector(".grana .big")?.textContent).toBe("87");
    expect(corpo.textContent).not.toContain("NaN");
  });

  it("never runs what comes in a name, and only links a phone WhatsApp can open", async () => {
    subir(() => ({ data: RESUMO, error: null }));
    const corpo = await abrir();
    expect(corpo.querySelector("img")).toBeNull();
    expect(corpo.textContent).toContain("Vendedora <img src=x onerror=alert(1)>");
    const linhas = [...corpo.querySelectorAll(".tabela tr")].slice(1);
    expect(linhas[0]?.querySelector("a")?.getAttribute("href")).toBe("https://wa.me/5511999990000");
    expect(linhas[1]?.querySelector("a")).toBeNull();
    expect(linhas[1]?.textContent).toContain("(sem nome)");
    expect(linhas[1]?.textContent).toContain("telefone inválido");
    expect(linhas[1]?.textContent).toContain("nunca");
    expect(linhas[2]?.textContent).toContain("sem telefone");
    expect(linhas[2]?.textContent).toContain("Paulo");
    expect(linhas[0]?.textContent).toContain("sem dono");
  });

  it("Dividir asks first, gives one card to each closer in turns and skips who has an owner", async () => {
    const rpc = subir((nome) => (nome === "crm_distribuir" ? { data: { ok: true }, error: null } : { data: RESUMO, error: null }));
    const corpo = await abrir();
    const atualizar = vi.fn();
    document.getElementById("btAtualizar")?.addEventListener("click", atualizar);
    const botao = corpo.querySelector<HTMLButtonElement>("[data-ass-dividir]");
    expect(botao?.textContent).toBe("Dividir as 11 sem dono entre Yan e Paulo");

    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(false);
    botao?.click();
    await Promise.resolve();
    expect(confirmar.mock.calls[0]?.[0]).toContain("Yan: 6\nPaulo: 5");
    expect(rpc.mock.calls.filter(([nome]) => nome === "crm_distribuir")).toHaveLength(0); // "Cancelar" writes nothing

    confirmar.mockReturnValue(true);
    botao?.click();
    await vi.waitFor(() => expect(atualizar).toHaveBeenCalledTimes(1));
    const chamadas = rpc.mock.calls.filter(([nome]) => nome === "crm_distribuir").map(([, args]) => args);
    expect(chamadas).toHaveLength(11);
    expect(chamadas.slice(0, 3)).toEqual([
      { p_cartao: 1, p_para: "u-yan" }, { p_cartao: 2, p_para: "u-paulo" }, { p_cartao: 10, p_para: "u-yan" },
    ]);
    expect(chamadas.some((a) => a?.p_cartao === 3)).toBe(false); // card 3 already belongs to Paulo
    // the only RPCs this section ever calls
    expect(new Set(rpc.mock.calls.map(([nome]) => nome))).toEqual(new Set(["admin_assinaturas_resumo", "crm_distribuir"]));
  });

  it("stops at the first failure and says how far it got", async () => {
    let n = 0;
    const rpc = subir((nome) => {
      if (nome !== "crm_distribuir") return { data: RESUMO, error: null };
      n += 1;
      return n <= 2 ? { data: { ok: true }, error: null } : { data: null, error: { message: "apenas admin" } };
    });
    const corpo = await abrir();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    corpo.querySelector<HTMLButtonElement>("[data-ass-dividir]")?.click();
    await vi.waitFor(() => expect(document.getElementById("toast")?.textContent).toBe("Parou em 2 de 11: apenas admin"));
    expect(rpc.mock.calls.filter(([nome]) => nome === "crm_distribuir")).toHaveLength(3);
  });

  it("Abrir a esteira goes to the Esteiras tab, at Encerrou e não renovou", async () => {
    subir(() => ({ data: RESUMO, error: null }));
    const corpo = await abrir();
    const aba = vi.fn();
    document.querySelector('[data-tab="esteiras"]')?.addEventListener("click", aba);
    const rolar = vi.fn();
    (document.getElementById("caixa-perdido") as HTMLElement).scrollIntoView = rolar;
    corpo.querySelector<HTMLButtonElement>("[data-ass-esteira]")?.click();
    expect(aba).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(rolar).toHaveBeenCalledTimes(1));
  });

  it("nobody left to call: no alarm and no Dividir button", async () => {
    subir(() => ({ data: { ...RESUMO, nunca_chamados: 0, nunca_sairam: 0, nunca_aguardando: 0, nunca_sem_dono: 0, lista: [] }, error: null }));
    const corpo = await abrir();
    expect(corpo.querySelector(".alerta")).toBeNull();
    expect(corpo.querySelector("[data-ass-dividir]")).toBeNull();
    expect(corpo.querySelector(".tabela")).toBeNull();
    expect(corpo.textContent).toContain("Ninguém esquecido.");
  });

  it("before the migration is applied the section explains itself instead of breaking", async () => {
    subir(() => ({ data: null, error: { message: "Could not find the function public.admin_assinaturas_resumo without parameters in the schema cache" } }));
    const corpo = await abrir();
    expect(corpo.textContent).toContain("Esta seção ainda não foi ligada no banco.");
    expect(corpo.textContent).toContain("20261216100000_admin_assinaturas_resumo");
    expect(corpo.querySelector(".grana")).toBeNull();
  });

  it("someone who is not admin gets the refusal of the database, not numbers", async () => {
    subir(() => ({ data: null, error: { message: "apenas admin" } }));
    const corpo = await abrir();
    expect(corpo.textContent).toContain("Não foi possível carregar as assinaturas.");
    expect(corpo.textContent).toContain("apenas admin");
  });
});
