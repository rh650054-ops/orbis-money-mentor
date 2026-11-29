import { describe, expect, it } from "vitest";
import { financeiroMesSchema } from "../api/financeiro-mes-schema";
import { manchete as bruta } from "./meu-negocio-manchete";

// the currency format uses a non-breaking space
const manchete = (...a: Parameters<typeof bruta>) => { const m = bruta(...a); return { ...m, texto: m.texto.replace(/\u00a0/g, " "), nota: m.nota.replace(/\u00a0/g, " ") }; };

const base = financeiroMesSchema.parse({
  status: "completo", faturamento: 150, a_receber: 0, cmv: 40, faturamento_sem_custo: 0, sem_custo: { sem_produto: 0, produto_sem_custo: 0 },
  despesas_operacionais: 0, despesas_banco_nao_somadas: 0, lucro_bruto: 110, lucro_operacional: 110, margem: 73, margem_vendas_com_custo: 73,
  dias_com_venda: 1, estoque: 0, produtos: { ativos: 1, com_custo: 1 }, divergencia: { dias: 0, total_dias_salvos: 150 },
});
const caixa = { recebido: 150, despesas: 0, compras: 0, valor: 150, pendente: 0, status: "completo" };
const antiga = { selo: null, nota: "antiga" };

describe("Meu negócio · E6 headline (29/11/2026)", () => {
  it("nothing missing: the measured profit", () => {
    const m = manchete({ ...base, resultados: { apurado: 110, estimado: { valor: 110, minimo: 110, cmv_estimado: 0 }, falta: [], caixa } }, antiga);
    expect(m).toMatchObject({ titulo: "Lucro operacional", texto: "R$ 110", selo: null });
  });

  it("sales without cost: an estimate, said as one, with what is missing (never as measured)", () => {
    const m = manchete({ ...base, resultados: { apurado: null, estimado: { valor: 90, minimo: 90, cmv_estimado: 20 },
      falta: [{ tipo: "vendas_sem_custo", valor: 50, n: 0, como: "custo estimado pela margem das vendas com custo" }], caixa } }, antiga);
    expect(m.titulo).toBe("Lucro estimado");
    expect(m.texto).toBe("R$ 90");
    expect(m.selo).toBe("Estimado");
    expect(m.nota).toMatch(/R\$ 50 vendidos sem custo \(custo estimado/);
  });

  it("a bank expense to confirm: the range from the minimum", () => {
    const m = manchete({ ...base, resultados: { apurado: null, estimado: { valor: 75, minimo: 60, cmv_estimado: 0 },
      falta: [{ tipo: "gastos_para_conferir", valor: 15, n: 1 }], caixa } }, antiga);
    expect(m.texto).toBe("R$ 60 a R$ 75");
    expect(m.nota).toMatch(/1 gasto do banco para conferir/);
  });

  it("no base to estimate: no number at all", () => {
    const m = manchete({ ...base, resultados: { apurado: null, estimado: { valor: null, minimo: null, cmv_estimado: null },
      falta: [{ tipo: "vendas_sem_custo", valor: 80, n: 0, como: "sem base para estimar" }], caixa } }, antiga);
    expect(m).toMatchObject({ titulo: "Lucro ainda não apurado", texto: "—", selo: "Incompleto" });
  });

  it("an older server (no results): the Entrega 2 headline", () => {
    expect(manchete(base, antiga)).toMatchObject({ titulo: "Lucro operacional", texto: "R$ 110", nota: "antiga" });
    expect(base.resultados).toBeFalsy();
  });
});
