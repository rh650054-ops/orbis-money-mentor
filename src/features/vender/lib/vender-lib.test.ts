import { describe, expect, it } from "vitest";
import { vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import type { DiaConc } from "../types";
import { conciliacaoSchema } from "../types";
import { contaDoDia, diaDoHeroi, marcarSemLeitura, resumoSemana, type ContaDoDia } from "./conciliacao";
import { papelNasVendas, statusDoBanco } from "./bancos";
import { dicasDoDia } from "./dicas";
import { avisoDaSobra, origemDasEntradas, quandoLeu, rotuloDoDia, statusDoDia } from "./textos";

const dia = (p: Partial<DiaConc>): DiaConc => ({ dia: "2026-10-17", fez: 300, dinheiro: 0, caiu: 300, depois: 0, pessoal: 0, qtd: 3, conferido: true, ...p });

/** The rule of the tab: the parts always add up to what was sold (R$ 1 tolerance). */
const fecha = (c: ContaDoDia) => Math.abs((c.caiu ?? 0) + c.dinheiro + c.semForma + c.falta - c.sobra - c.vendido) < 1;

describe("a conta do dia", () => {
  it("'caiu' is only what entered the bank: cash never goes in it, and is never missing", () => {
    const c = contaDoDia(dia({ fez: 300, dinheiro: 50, caiu: 250 }));
    expect(c).toEqual({ vendido: 300, caiu: 250, dinheiro: 50, semForma: 0, falta: 0, sobra: 0 });
  });

  it("the parts add up to what was sold, in every case", () => {
    const casos: Partial<DiaConc>[] = [
      { caiu: 300 }, { caiu: 200 }, { caiu: 0 }, { caiu: 299.5 }, { dinheiro: 300, caiu: 0 }, { dinheiro: 250, caiu: 130 },
      { caiu: 90, sem_forma: 210 }, { caiu: 90, dinheiro: 40, sem_forma: 60 }, { caiu: 300, sem_forma: 300 }, { dinheiro: 20, caiu: 400, sem_forma: 30 },
    ];
    for (const p of casos) expect(fecha(contaDoDia(dia(p))), JSON.stringify(p)).toBe(true);
  });

  it("the sale is what the seller tapped, not the value the bank rewrites at midnight", () => {
    const c = contaDoDia(dia({ fez: 360, lancado: 300, caiu: 360 }));
    expect(c).toMatchObject({ vendido: 300, falta: 0, sobra: 60 });
  });

  it("Quick sale without a form: shown as such, not as cash and not as missing", () => {
    expect(contaDoDia(dia({ fez: 300, caiu: 100, sem_forma: 200 }))).toMatchObject({ dinheiro: 0, semForma: 200, falta: 0 });
    expect(contaDoDia(dia({ fez: 300, caiu: 100, sem_forma: 50 }))).toMatchObject({ semForma: 50, falta: 150 });
    // the bank already explains them: nothing left to ask
    expect(contaDoDia(dia({ fez: 300, caiu: 300, sem_forma: 200 }))).toMatchObject({ semForma: 0, falta: 0 });
  });

  it("no reading of the bank: unknown, never zero and never missing", () => {
    expect(contaDoDia(dia({ caiu: null, dinheiro: 40 }))).toMatchObject({ caiu: null, falta: 0, sobra: 0 });
  });

  it("bank stopped: from the last reading on, an empty day is unknown and never counted as missing", () => {
    const dias = [dia({ dia: "2026-10-18", caiu: 0, dinheiro: 100 }), dia({ dia: "2026-10-17", caiu: 0 }), dia({ dia: "2026-10-16", caiu: 0 }), dia({ dia: "2026-10-15", caiu: 300 })];
    const m = marcarSemLeitura(dias, "2026-10-17T15:00:00Z");
    expect(m.map((d) => d.caiu)).toEqual([null, null, 0, 300]);
    expect(resumoSemana(m)).toMatchObject({ vendido: 1200, caiu: 300, dinheiro: 100, falta: 300, semLeitura: 500 });
    expect(marcarSemLeitura(dias, null).map((d) => d.caiu)).toEqual([null, null, null, 300]);
  });

  it("hero = today, or yesterday's Foco when today has no sales", () => {
    const dias = [dia({ dia: "2026-10-18", fez: 0, caiu: 20 }), dia({ dia: "2026-10-17" })];
    expect(diaDoHeroi(dias, "2026-10-18").dia).toBe("2026-10-17");
    expect(diaDoHeroi([], "2026-10-18")).toMatchObject({ dia: "2026-10-18", fez: 0 });
  });

  it("week: cash apart from the bank, and what is left over on one day does not hide what is missing on another", () => {
    const t = resumoSemana([dia({ fez: 300, dinheiro: 50, caiu: 200 }), dia({ fez: 100, caiu: 150 }), dia({ fez: 0, caiu: 90 })]);
    expect(t).toEqual({ vendido: 400, caiu: 350, dinheiro: 50, semForma: 0, falta: 50, sobra: 50, semLeitura: 0, dias: 2 });
  });

  it("works with the function that is live today (none of the new fields)", () => {
    const c = conciliacaoSchema.parse({ hoje: "2026-10-18", tem_banco: true, ultima_leitura: null, dias: [{ dia: "2026-10-18", fez: 300, dinheiro: 0, caiu: 200, qtd: 3, conferido: false }] });
    expect(c.ultimas).toBeUndefined();
    expect(contaDoDia(c.dias[0]!)).toMatchObject({ vendido: 300, falta: 100, semForma: 0 });
    expect(origemDasEntradas(c.dias[0]!)).toBe("3 entradas");
  });
});

describe("as palavras da tela", () => {
  it("one status per day; today's gap is still to come, a past one is missing", () => {
    expect(statusDoDia(contaDoDia(dia({})), false)).toEqual({ tom: "ok", texto: "Bateu" });
    expect(statusDoDia(contaDoDia(dia({ caiu: 200 })), true).tom).toBe("pendente");
    expect(statusDoDia(contaDoDia(dia({ caiu: 200 })), false).tom).toBe("falta");
    expect(statusDoDia(contaDoDia(dia({ caiu: 400 })), false).tom).toBe("sobra");
    expect(statusDoDia(contaDoDia(dia({ caiu: 100, sem_forma: 200 })), true).texto).toMatch(/sem forma/);
    expect(statusDoDia(contaDoDia(dia({ caiu: null })), false).tom).toBe("sem_leitura");
  });

  it("more in the bank than marked: asks to check, and only mentions cash when there is cash", () => {
    expect(avisoDaSobra(contaDoDia(dia({})), true)).toBeNull();
    expect(avisoDaSobra(contaDoDia(dia({ caiu: 340 })), true)?.apoio).not.toMatch(/dinheiro/);
    expect(avisoDaSobra(contaDoDia(dia({ dinheiro: 250, caiu: 130 })), true)?.apoio).toMatch(/dinheiro/);
  });

  it("a reading from another day says which day", () => {
    expect(quandoLeu(null)).toBe("Aguardando o banco");
    expect(quandoLeu(new Date().toISOString())).toMatch(/^Lido às \d\d:\d\d$/);
    expect(quandoLeu("2026-10-17T15:00:00Z")).toBe("Lido em 17/10, às 12:00");
  });

  it("names where the entries came from, and the day", () => {
    expect(origemDasEntradas(dia({ qtd: 5, maq_qtd: 2 }))).toBe("3 no Pix e 2 na maquininha");
    expect(origemDasEntradas(dia({ qtd: 0, maq_qtd: 0 }))).toBe("nenhuma entrada ainda");
    expect(rotuloDoDia("2026-10-18", "2026-10-18")).toBe("hoje");
    expect(rotuloDoDia("2026-10-17", "2026-10-18")).toBe("sáb 17");
  });
});

describe("bancos", () => {
  const agora = Date.parse("2026-10-18T15:00:00Z");
  it("every bank gets ATIVO, ATENÇÃO or DESCONECTADO", () => {
    expect(statusDoBanco("UPDATED", "2026-10-18T14:00:00Z", agora).rotulo).toBe("ATIVO");
    expect(statusDoBanco("WAITING_USER_INPUT", null, agora)).toMatchObject({ rotulo: "DESCONECTADO", autorizar: true });
    expect(statusDoBanco("OUTDATED", "2026-10-18T14:00:00Z", agora).rotulo).toBe("ATENÇÃO");
    expect(statusDoBanco("UPDATED", null, agora).rotulo).toBe("ATENÇÃO");
    expect(statusDoBanco("UPDATED", "2026-10-16T10:00:00Z", agora).rotulo).toBe("ATENÇÃO");
  });

  it("says what each role does to the sales", () => {
    expect(papelNasVendas("pessoal")).toMatch(/fora das vendas/);
    expect(papelNasVendas("trabalho")).toMatch(/entra nas vendas/);
  });

  it("hints only when money is missing", () => {
    expect(dicasDoDia(dia({ pessoal: 100 }))).toEqual([]);
    const h = dicasDoDia(dia({ caiu: 200, pessoal: 100 }));
    expect(h).toHaveLength(1);
    expect(h[0]).toMatch(/Pessoal/);
  });
});
