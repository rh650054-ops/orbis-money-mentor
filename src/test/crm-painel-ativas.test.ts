import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// 04/12: "Ativas agora: 100" mixed plans with the Open Finance add-on (a second Hotmart subscription
// of someone who already has a plan). The card now shows subscribers, with add-ons apart.
const js = readFileSync(resolve(__dirname, "../../public/crm-admin-clientes.js"), "utf8");
const linha = js.split("\n").map((l) => l.trim()).find((l) => l.startsWith("const separarAtivas ="));
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const separarAtivas = new Function(`${linha}; return separarAtivas;`)() as (p: unknown) => { assinantes: number; adicionais: number; planos: [string, number][]; extras: [string, number][] };

describe("CRM panel: subscribers vs add-ons", () => {
  it("the production mix of 03/12 gives 90 subscribers and 10 add-ons", () => {
    const r = separarAtivas({ "Vant Pro": 32, "VANT Pro Anual": 4, "Membro Fundador": 54, "Banco Open Finance:": 9, "Adiciona OpenFinance": 1 });
    expect(r.assinantes).toBe(90);
    expect(r.adicionais).toBe(10);
    expect(r.extras).toEqual([["Banco Open Finance", 9], ["Adiciona OpenFinance", 1]]);
  });
  it("no data, or no add-ons, never breaks the card", () => {
    expect(separarAtivas(null)).toMatchObject({ assinantes: 0, adicionais: 0 });
    expect(separarAtivas({ "Vant Pro": "3" })).toMatchObject({ assinantes: 3, adicionais: 0 });
  });
  it("labels say where leads come from; commission and counts are untouched", () => {
    expect(js).toContain("Leads (link VANT)");
    expect(js).toContain("Assinantes agora (Hotmart)");
    expect(js).toContain("reais(p.comissao_total)");
    expect(js).not.toContain("Leads no link");
  });
});
