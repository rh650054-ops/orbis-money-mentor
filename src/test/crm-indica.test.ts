// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

// 30/11: VANT Indica inside the CRM Afiliados tab (public/crm-indica.js).
const codigo = readFileSync(resolve(__dirname, "../../public/crm-indica.js"), "utf8");
const html = readFileSync(resolve(__dirname, "../../public/crm.html"), "utf8");
type Render = (el: HTMLElement, ctx: object) => Promise<void>;

const resumo = {
  novos_afiliados: 3, afiliados_com_venda: 1, cadastros: 14, testes: 5, assinaturas: 5, conversao: 35.7, receita: 199.6,
  comissoes: { pendentes: 14.97, disponiveis: 35.88, em_processamento: 0, pagas: 52.3, em_analise: 1 }, custo_por_assinante: 10.17,
  saques: { abertos: 1, valor_aberto: 50.85, pagos_no_periodo: 1, prazo_medio_horas: 20.5 }, alertas_abertos: 1,
  proximo_pagamento: "2026-12-10", prazo_pedido: "2026-12-05",
  ciclos: [{ pagar_em: "2026-12-10", saques: 1, homologacao: 0, valor: 50.85, valor_real: 50.85 }],
  por_parceiro: [{ code: "7X4K9P2M", nome: "Rodrigo M.", tipo: "indica", contrato_especial: false, cliques: 128, cadastros: 14, testes: 5, assinaturas: 5, receita: 169.5, comissao: 50.85, custo_por_assinante: 10.17 }],
};
const saques = [{ id: 1, code: "7X4K9P2M", vant_id: "VANT-7X4K9P2M", nome: "Rodrigo M.", valor: 50.85, status: "solicitado", pix_tipo: "cpf", pix: "123•••••909", pedido_em: "2026-11-30T18:04:00Z", revisar: false, valido: 50.85, atrasado: false, pagar_em: "2026-12-10" }];

function contexto(pagador: boolean) {
  const rpc = vi.fn(async (nome: string) => ({
    error: null,
    data: { indica_eh_pagador: pagador, crm_indica_resumo: resumo, crm_indica_saques: saques, crm_indica_alertas: [], crm_indica_materiais: [] }[nome] ?? null,
  }));
  const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]!);
  const brl = (v: number) => "R$ " + (Number(v) || 0).toFixed(2).replace(".", ",");
  return { rpc, ctx: { sb: { rpc }, toast: vi.fn(), esc, brl } };
}

describe("CRM · VANT Indica", () => {
  let render: Render;
  beforeAll(() => {
    new Function(codigo)();
    render = (window as unknown as { CRMIndica: { render: Render } }).CRMIndica.render;
  });

  it("loads before crm.js", () => {
    expect(html.indexOf("/crm-indica.js")).toBeGreaterThan(0);
    expect(html.indexOf("/crm-indica.js")).toBeLessThan(html.indexOf("/crm.js?"));
  });

  it("the team reads every indicator and the queue, without action buttons", async () => {
    const el = document.createElement("div");
    const { ctx } = contexto(false);
    await render(el, ctx);
    for (const t of ["Novos afiliados", "Afiliados que vendem", "Custo por assinante", "Saques abertos", "Próximo pagamento", "10/12/2026 · pedidos até 05/12/2026", "Pagar em 10/12/2026", "Ciclo de 10/12/2026 · total a pagar R$ 50,85", "pagar em 10/12/2026", "Rodrigo M.", "R$ 10,17", "123•••••909"]) {
      expect(el.textContent).toContain(t);
    }
    expect(el.querySelector('[data-ind-acao="pagar"]')).toBeNull();
    expect(el.textContent).toContain("Somente leitura");
  });

  it("the payer pays with the Pix transaction id", async () => {
    const el = document.createElement("div");
    const { ctx, rpc } = contexto(true);
    await render(el, ctx);
    (el.querySelector('[data-ind-tx="1"]') as HTMLInputElement).value = "E000123";
    (el.querySelector('[data-ind-acao="pagar"]') as HTMLButtonElement).click();
    await Promise.resolve();
    expect(rpc).toHaveBeenCalledWith("indica_saque_admin", expect.objectContaining({ p_saque: 1, p_acao: "pagar", p_transacao: "E000123" }));
  });
});
