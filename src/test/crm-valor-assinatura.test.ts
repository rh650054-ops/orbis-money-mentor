import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// 30/11: the CRM showed "Paga por mês R$ 418,80" and "1 cobrança feita" for a seller who started
// the annual Pix and never paid. Only a subscription that is still standing pays something.
const crm = readFileSync(resolve(__dirname, "../../public/crm.js"), "utf8");

const linha = crm.split("\n").find((l) => l.startsWith("const assinaturaDePe="));
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const assinaturaDePe = new Function(`${linha}; return assinaturaDePe;`)() as (h: unknown) => boolean;

describe("CRM: who is paying", () => {
  it("active and late-renewal subscriptions pay", () => {
    expect(assinaturaDePe({ situacao: "Assinatura ativa" })).toBe(true);
    expect(assinaturaDePe({ situacao: "Pagamento atrasado" })).toBe(true);
  });

  it("started-and-never-paid, ended and cancelled do not pay", () => {
    for (const situacao of ["Começou e não pagou", "Assinatura encerrada", "CANCELED", "CANCELLED_BY_CUSTOMER", "Sem assinatura", "", null]) {
      expect(assinaturaDePe({ situacao })).toBe(false);
    }
    expect(assinaturaDePe(null)).toBe(false);
  });

  it("the value, the charges count and the period all follow the rule", () => {
    expect(crm).toContain("pago:h&&h.valor&&assinaturaDePe(h)?Number(h.valor):null");
    expect(crm).toContain("f.hot.recorrencia&&assinaturaDePe(f.hot)?");
    expect(crm).toContain('f.anual?"Paga por ano":"Paga por mês"');
    expect(crm).not.toContain('{k:"Paga por mês"');
  });
});
