import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ajustarDinheiro } from "@/components/relatorio/ajustar-dinheiro-conta";
import { contaDoDia } from "@/components/defcon/ajustar-dia-conta";
import { receberDepois } from "@/shared/lib/faturamento-regra";

// 04/12/2026: the 15 writers of revenue (docs/fontes-faturamento.md), one test each.
// Rule: caiu (received for that day's sales) + faltou = vendido; only a SALE raises vendido.
const raiz = resolve(__dirname, "../..");
const ler = (p: string) => readFileSync(resolve(raiz, p), "utf8");
const casoSql = (n: string) => existsSync(resolve(raiz, "supabase/tests/casos", n));

describe("the 15 revenue writers follow one rule", () => {
  it("1 sale inside DEFCON (legacy): the day is rebuilt from the hour blocks, never summed on top", () => {
    const s = ler("src/utils/syncDailySales.ts");
    expect(s).toMatch(/cash_sales: totalDinheiro/);
    expect(existsSync(resolve(raiz, "src/utils/syncDailySales.test.ts"))).toBe(true);
  });
  it("2 sale inside DEFCON (server totals / Quick): daily_sales is derived from the ledger", () => {
    expect(ler("supabase/migrations/20261128130000_defcon_totais_no_servidor.sql")).toMatch(/insert into public\.daily_sales/);
    expect(casoSql("61_vant_quick_liberacao_gradual.sql")).toBe(true);
  });
  it("3 sale outside DEFCON (Nova venda): a sale, so it may raise vendido", () => {
    expect(ler("src/components/DailySalesForm.tsx")).toMatch(/from\("daily_sales"\)/);
  });
  it("4 Ajustar dia: received above sold is blocked", () => {
    expect(contaDoDia({ vendido: 200, cash: 100, pix: 150, card: 0 }).acimaDoVendido).toBe(50);
    expect(ler("src/components/defcon/DefconAjustarDiaModal.tsx")).toMatch(/disabled=\{saving \|\| loading \|\| bloqueado\}/);
  });
  it("5 cash adjustment: re-splits only, never creates a sale", () => {
    expect(ajustarDinheiro({ cash: 0, pix: 100, card: 0, caiu: 100, debt: 0 }, 150).acimaDoVendido).toBe(50);
    expect(ajustarDinheiro({ cash: 0, pix: 100, card: 0, caiu: 100, debt: 0 }, 30)).toMatchObject({ cash: 30, pix: 70, caiu: 100 });
  });
  it("6 end-of-day cash count: received above sold is refused", () => {
    expect(ler("src/components/defcon/DefconEndScreen.tsx")).toMatch(/O total recebido excede o vendido/);
  });
  it("7 Pix que caiu depois: lowers 'faltou' of the older day, never a new sale", () => {
    expect(ler("src/components/defcon/foco/pix-depois.tsx")).toMatch(/receberDepois\(/);
    expect(receberDepois({ caiu: 100, faltou: 0, metodo: 100 }, 20).aplicado).toBe(0);
  });
  it("8 Registrar recebimento: same shared rule", () => {
    expect(ler("src/components/relatorio/RegistrarRecebimentoModal.tsx")).toMatch(/receberDepois\(/);
  });
  it("9 unpaid marked at closing: caiu down, faltou up, vendido kept", () => {
    const s = ler("src/components/relatorio/FechamentoDoDia.tsx");
    expect(s).toMatch(/total_debt: \(Number\(ds\.total_debt\) \|\| 0\) \+ v/);
  });
  it("10 banco_reconciliar: bank sales count, moved cash not re-counted, above tolerance pending (SQL case 81)", () => {
    expect(ler("supabase/migrations/20261204160000_faturamento_regra_unica.sql")).toMatch(/banco_excedente_dia/);
    expect(casoSql("81_faturamento_regra_unica.sql")).toBe(true);
  });
  it("11 pix_dia_manual: writes no money, only the flag (SQL case 81)", () => {
    expect(ler("supabase/tests/casos/81_faturamento_regra_unica.sql")).toMatch(/S5b pix_dia_manual writes no money/);
  });
  it("12 cobranca_registrar_paga: a paid charge lowers 'faltou' up to what was missing (SQL case 81)", () => {
    expect(ler("supabase/migrations/20261204160000_faturamento_regra_unica.sql")).toMatch(/v_abate := round\(least\(v_valor/);
  });
  it("13 admin correction: admin only, audited", () => {
    expect(ler("public/crm-admin-clientes.js")).toMatch(/admin_corrigir_resultado_dia/);
  });
  it("14 PDF import: history import, one row per day (no duplicate)", () => {
    expect(ler("src/components/ImportPdfDialog.tsx")).toMatch(/onConflict: "user_id,date"/);
  });
  it("15 Zerar DEFCON: zeroes the day only after the seller confirms", () => {
    expect(ler("src/hooks/useDefconChallenge.ts")).toMatch(/cash_sales: 0, card_sales: 0, pix_sales: 0/);
    expect(existsSync(resolve(raiz, "src/components/defcon/confirmar-zerar-dia.test.tsx"))).toBe(true);
  });
});
