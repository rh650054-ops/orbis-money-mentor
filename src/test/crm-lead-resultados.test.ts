/* CRM · "Resultados dele na VANT" in the lead drawer (20/12/2026, Rick). crm.js is plain browser
   JS under public/, so the tests run the real block between the <resultados> markers, with the
   real brl/esc/dbr helpers of the same file. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

const ler = (arquivo: string) => readFileSync(resolve(__dirname, "../../public", arquivo), "utf8");
const crm = ler("crm.js");
const pagina = ler("crm.html");
const linha = (inicio: string) => {
  const l = crm.split("\n").find((x) => x.startsWith(inicio));
  if (!l) throw new Error(`crm.js lost the line ${inicio}`);
  return l;
};
const bloco = crm.slice(crm.indexOf("// <resultados>"), crm.indexOf("// </resultados>"));

type Uso = { tipo: string; cor: string; ic: string; titulo: string; texto: string };
type Resultado = Record<string, unknown>;
type Puras = {
  resHoras: (min: unknown) => string;
  resPorHora: (vendido: unknown, min: unknown) => number | null;
  resMes: (m: unknown) => string;
  resDia: (d: unknown) => string;
  resDiasEntre: (a: unknown, b: unknown) => number | null;
  resHa: (n: number | null) => string;
  resUso: (r: Resultado) => Uso;
  resultadosHTML: (r: Resultado | null) => string;
};
const P = new Function(
  `${linha("const dbr=")}\n${linha("const brl=")}\n${linha("const esc=")}\n${bloco};
   return { resHoras, resPorHora, resMes, resDia, resDiasEntre, resHa, resUso, resultadosHTML };`,
)() as Puras;

/* A real shape seen in production on 20/12 (numbers kept, person not): a trial lead who sold
   R$ 1.076,29 in 3 days of Foco, is 80th in the month and never opened the Ranking. */
const SO_FOCO: Resultado = {
  conta: true, hoje: "2026-12-20",
  geral: { vendido: 1076.29, dias_venda: 3, dias_foco: 3, minutos: 698, primeiro: "2026-12-17", ultimo: "2026-12-19" },
  meses: [{ mes: "2026-12", vendido: 1076.29, dias_venda: 3, dias_foco: 3, minutos: 698, vendido_medido: 1076.29, minutos_medidos: 698 }],
  dias: [
    { dia: "2026-12-19", vendido: 40, minutos: 60, foco: true },
    { dia: "2026-12-18", vendido: 561.3, minutos: 300, foco: true },
    { dia: "2026-12-17", vendido: 474.99, minutos: 338, foco: true },
  ],
  ranking: { abriu_em: null, oculto: false, mes_valor: 886.28, mes_posicao: 80, meses_pontuados: 1 },
};
const com = (geral: Resultado, ranking: Resultado): Resultado => ({
  ...SO_FOCO, geral: { ...(SO_FOCO.geral as Resultado), ...geral }, ranking: { ...(SO_FOCO.ranking as Resultado), ...ranking },
});

describe("CRM · lead results: numbers", () => {
  it("writes hours the way the app does", () => {
    expect(P.resHoras(698)).toBe("11h38");
    expect(P.resHoras(60)).toBe("1h00");
    expect(P.resHoras(29)).toBe("29min");
    expect(P.resHoras(0)).toBe("—");
    expect(P.resHoras(null)).toBe("—");
  });

  it("R$ per hour needs a sale and at least 15 measured minutes", () => {
    expect(P.resPorHora(561.3, 300)).toBe(112.26);
    expect(P.resPorHora(1076.29, 698)).toBe(92.52);
    expect(P.resPorHora(200, 10)).toBeNull();   // 10 min would read as R$ 1.200/h
    expect(P.resPorHora(0, 300)).toBeNull();
    expect(P.resPorHora(398, null)).toBeNull();  // a day with a sale and no measured time
  });

  it("names months and days without a timezone in the middle", () => {
    expect(P.resMes("2026-12")).toBe("dez/26");
    expect(P.resMes("2026-09")).toBe("set/26");
    expect(P.resMes("")).toBe("—");
    expect(P.resDia("2026-12-19")).toBe("sáb 19/12");
    expect(P.resDia("2026-12-20")).toBe("dom 20/12");
    expect(P.resDiasEntre("2026-12-19", "2026-12-20")).toBe(1);
    expect(P.resDiasEntre("2026-10-08", "2026-12-20")).toBe(73);
    expect(P.resDiasEntre(null, "2026-12-20")).toBeNull();
    expect([P.resHa(0), P.resHa(1), P.resHa(73), P.resHa(null)]).toEqual(["hoje", "ontem", "há 73 dias", ""]);
  });
});

describe("CRM · lead results: only the Foco, or the Ranking too?", () => {
  it("used the Foco and never opened the Ranking: says so, with the position he has not seen", () => {
    const u = P.resUso(SO_FOCO);
    expect(u.tipo).toBe("so_foco");
    expect(u.titulo).toBe("Só usou o Modo Foco (DEFCON).");
    expect(u.texto).toContain("nunca abriu o Ranking");
    expect(u.texto).toContain("80º");
    expect(u.texto).toContain("ainda não viu");
  });

  it("used the Foco and opened the Ranking", () => {
    const u = P.resUso(com({}, { abriu_em: "2026-12-17" }));
    expect(u.tipo).toBe("foco_ranking");
    expect(u.texto).toContain("abriu o Ranking em 17/12");
    expect(u.texto).not.toContain("ainda não viu");
  });

  it("never sold and never ran a Foco", () => {
    expect(P.resUso(com({ vendido: 0, dias_venda: 0, dias_foco: 0, minutos: 0, ultimo: null }, { mes_posicao: null })).tipo).toBe("nada");
    const abriu = P.resUso(com({ vendido: 0, dias_venda: 0, dias_foco: 0, ultimo: null }, { abriu_em: "2026-12-16", mes_posicao: null }));
    expect(abriu.tipo).toBe("nada");
    expect(abriu.texto).toContain("Abriu o Ranking em 16/12");
  });

  it("registered sales without ever starting a Foco", () => {
    const u = P.resUso(com({ dias_foco: 0, minutos: 0 }, { mes_posicao: null }));
    expect(u.tipo).toBe("sem_foco");
    expect(u.texto).toContain("3 dias");
  });

  it("stopped before the Ranking screen was tracked: does not claim he never opened it", () => {
    const u = P.resUso(com({ ultimo: "2026-10-03" }, { mes_posicao: null }));
    expect(u.tipo).toBe("sem_registro");
    expect(u.texto).not.toContain("nunca abriu");
  });

  it("says when the seller chose to stay out of the ranking", () => {
    expect(P.resUso(com({}, { oculto: true })).texto).toContain("Escolheu não aparecer no ranking");
  });
});

describe("CRM · lead results: the drawer section", () => {
  it("shows the months, the days and the hours of the lead", () => {
    document.body.innerHTML = `<div id="x">${P.resultadosHTML(SO_FOCO)}</div>`;
    const texto = document.getElementById("x")?.textContent ?? "";
    expect(texto).toContain("Só usou o Modo Foco (DEFCON).");
    expect(texto).toContain("R$ 1.076,29");
    expect(texto).toContain("11h38");
    expect(texto).toContain("R$ 92,52");          // per hour over the measured days
    expect(texto).toContain("80º · R$ 886,28");
    expect(texto).toContain("19/12/2026 · ontem");
    const tabelas = document.querySelectorAll("#x table.res");
    expect(tabelas).toHaveLength(2);
    expect(tabelas[0]?.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(tabelas[1]?.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(tabelas[1]?.textContent).toContain("sex 18/12");
    expect(tabelas[1]?.textContent).toContain("R$ 112,26");
  });

  it("flags a day sold without the Foco and leaves the hour columns empty", () => {
    const r = { ...SO_FOCO, dias: [{ dia: "2026-12-16", vendido: 22, minutos: null, foco: false }] };
    document.body.innerHTML = `<div id="x">${P.resultadosHTML(r)}</div>`;
    const linha = document.querySelector("#x table.res:last-of-type tbody tr");
    expect(linha?.textContent).toContain("sem Foco");
    expect(linha?.querySelectorAll("td")[2]?.textContent).toBe("—");
    expect(linha?.querySelectorAll("td")[3]?.textContent).toBe("—");
  });

  it("a lead without an account, or one who never sold, gets one honest line and no empty table", () => {
    expect(P.resultadosHTML({ conta: false })).toContain("Ainda não criou conta");
    expect(P.resultadosHTML(null)).toContain("Ainda não criou conta");
    const nada = P.resultadosHTML(com({ vendido: 0, dias_venda: 0, dias_foco: 0, minutos: 0, ultimo: null }, { mes_posicao: null }));
    expect(nada).toContain("Nunca vendeu pela VANT.");
    expect(nada).not.toContain("<table");
  });

  it("the drawer asks for the results of the opened card, and the page ships the styles", () => {
    expect(crm).toContain('sb.rpc("crm_lead_resultados",{p_cartao:f.cartaoId})');
    expect(crm).toContain('<div id="dr-res" data-cartao="${f.cartaoId}">');
    expect(crm).toContain("void carregarResultados(f);");
    expect(pagina).toContain(".res td{");
    expect(pagina).toContain(".res-sem{");
  });
});

describe("CRM · lead results: opened from another screen by the card id (Rick, 20/12)", () => {
  const fonte = crm.slice(crm.indexOf("// <ficha-do-cartao>"), crm.indexOf("// </ficha-do-cartao>"));
  type Ficha = { id: number; cartaoId: number };
  const montar = (fichas: Ficha[]) => {
    document.body.innerHTML = '<div id="veu"></div><aside id="drawer"></aside>';
    const abrir = vi.fn();
    const carregarResultados = vi.fn(async () => undefined);
    const fechar = vi.fn();
    const abrirFichaDoCartao = new Function("FICHAS", "abrir", "carregarResultados", "fechar", "esc",
      `${fonte}; return abrirFichaDoCartao;`)(fichas, abrir, carregarResultados, fechar,
      (v: unknown) => String(v).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m] ?? m))) as (c: unknown, n?: string) => string;
    return { abrirFichaDoCartao, abrir, carregarResultados };
  };

  it("a card that is loaded opens its full drawer", () => {
    const t = montar([{ id: 0, cartaoId: 900 }, { id: 7, cartaoId: 4321 }]);
    expect(t.abrirFichaDoCartao(4321, "Fulano")).toBe("ficha");
    expect(t.abrir).toHaveBeenCalledWith(7);
    expect(t.carregarResultados).not.toHaveBeenCalled();   // the full drawer asks for them itself
  });

  it("a card outside the loaded ones still shows the results, and only them", () => {
    const t = montar([{ id: 0, cartaoId: 900 }]);
    expect(t.abrirFichaDoCartao("4321", "Ex <b>assinante</b>")).toBe("resultados");
    expect(t.abrir).not.toHaveBeenCalled();
    expect(t.carregarResultados).toHaveBeenCalledWith({ cartaoId: 4321 });
    const dr = document.getElementById("drawer") as HTMLElement;
    expect(dr.dataset.on).toBe("1");
    expect(dr.querySelector("h3")?.textContent).toBe("Ex <b>assinante</b>");   // as text, not markup
    expect(dr.querySelector("#dr-res")?.getAttribute("data-cartao")).toBe("4321");
    expect(crm).toContain("window.abrirFichaDoCartao=abrirFichaDoCartao;");
  });
});
