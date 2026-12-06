/* Raio-X math, pure (tested): state colors, "o que mais pesou", filters, recipients. */
import { COR } from "@/components/financas/planejar/ui";
import { referencia, type CatAnalise } from "@/components/financas/analise/tipos";
import type { CategoriaRX, Filtros, LancamentoRX } from "../types";

export const LARANJA = "#FF9F43";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const mesCurto = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1] ?? "";
export const mesAnterior = (iso: string) => {
  const d = new Date(`${iso.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 10);
};

/** Not spending: money that only moved, card bill paid (its purchases are already counted), unknown. */
export const FORA_DO_PESO = new Set(["transferencia_propria", "fatura_cartao", "nao_identificado", "estorno"]);

export function variacao(total: number, anterior: number): number | null {
  if (anterior <= 0) return null;
  return Math.round(((total - anterior) / anterior) * 100);
}

export interface Estado { cor: string; texto: string; pct: number }

/** Bar color = state, never identity. Uses the Análise reference (teto/ritmo/média) when there is one,
 *  otherwise compares with last month. */
export function estadoCategoria(c: CategoriaRX, ref: CatAnalise | undefined, corrente: boolean, mesAnt: string): Estado {
  if (ref) {
    const r = referencia(ref, corrente);
    if (r.metrica === "Teto") {
      // 02/11: a budget is not "normal": say how much of it is gone
      const pct = Math.round(r.pct);
      return { cor: r.cor, texto: pct > 100 ? `passou do teto (${pct}%)` : `${pct}% do teto`, pct: Math.min(100, r.pct) };
    }
    if (r.metrica) {
      const x = r.pct / 100;
      const texto = x >= 2 ? `${Math.floor(x)}x acima do normal` : x > 1.05 ? `+${Math.round((x - 1) * 100)}% acima do normal` : x < 0.9 ? "abaixo do normal" : "no normal";
      return { cor: r.cor, texto, pct: Math.min(100, r.pct) };
    }
  }
  const v = variacao(c.total, c.anterior);
  if (v === null) return { cor: COR.mute, texto: "novo este mês", pct: 100 };
  // 02/11: a month still running vs a whole closed month ("-89% vs out." on day 2) is not a comparison
  if (corrente) {
    const pct = Math.round((c.total / c.anterior) * 100);
    return { cor: COR.mute, texto: `${pct}% do que foi em ${mesCurto(mesAnt)}`, pct: Math.min(100, pct) };
  }
  const cor = v <= -10 ? COR.verde : v <= 10 ? COR.mute : v <= 30 ? COR.ouro : v <= 100 ? LARANJA : COR.coral;
  const texto = v >= 100 ? `${Math.round(c.total / c.anterior)}x ${mesCurto(mesAnt)}` : `${v > 0 ? "+" : ""}${v}% vs ${mesCurto(mesAnt)}.`;
  return { cor, texto, pct: Math.min(100, c.anterior > 0 ? (c.total / c.anterior) * 100 : 100) };
}

export function aplicarFiltros(lista: LancamentoRX[], f: Filtros): LancamentoRX[] {
  const q = f.texto.trim().toLowerCase();
  return lista.filter((l) => {
    const entre = l.movimento === "entre_contas";
    if (f.transferencias !== entre) return false;
    if (q && !`${l.descricao} ${l.comerciante ?? ""} ${l.banco ?? ""}`.toLowerCase().includes(q)) return false;
    if (f.bancos.length && !f.bancos.includes(l.banco ?? "")) return false;
    if (f.categorias.length && !f.categorias.includes(l.categoria)) return false;
    if (f.esfera && l.esfera !== f.esfera) return false;
    if (f.tipo && l.tipo !== f.tipo) return false;
    if (f.identificacao === "nao" && l.categoria !== "nao_identificado") return false;
    if (f.identificacao === "sim" && l.categoria === "nao_identificado") return false;
    if (f.min != null && l.valor < f.min) return false;
    if (f.max != null && l.valor > f.max) return false;
    return true;
  });
}

/** How many filters are on (for the chip counter). */
export function contarFiltros(f: Filtros): number {
  return (f.bancos.length ? 1 : 0) + (f.categorias.length ? 1 : 0) + (f.esfera ? 1 : 0) + (f.tipo ? 1 : 0)
    + (f.transferencias ? 1 : 0) + (f.identificacao ? 1 : 0) + (f.min != null || f.max != null ? 1 : 0);
}

/** "Onde mais foi": top recipients of a category. */
export function destinatarios(lista: LancamentoRX[], n = 3): { nome: string; total: number; qtd: number }[] {
  const m = new Map<string, { nome: string; total: number; qtd: number }>();
  for (const l of lista) {
    const nome = (l.comerciante || l.descricao || "Sem nome").trim();
    const k = nome.toUpperCase();
    const x = m.get(k) ?? { nome, total: 0, qtd: 0 };
    x.total += l.valor; x.qtd += 1;
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.total - a.total).slice(0, n);
}

export const nomeDestinatario = (l: LancamentoRX) => (l.comerciante || l.descricao || "Sem nome").trim();

/** 02/11: which "Vant percebeu" alerts to show. With a teto, only when the teto is really being
 *  eaten (half of it gone) — a R$ 85 grocery run on day 2 against a R$ 700 teto is not an alert.
 *  Without a teto, the server's pace rule stands. */
export function alertasValidos<A extends { categoria: string; total: number }>(
  alertas: A[], refs: Record<string, CatAnalise | undefined>,
): A[] {
  return alertas.filter((a) => {
    const ref = refs[a.categoria];
    if (!ref?.tem_teto || !(ref.normal > 0)) return true;
    return a.total >= ref.normal * 0.5;
  });
}

/** 06/12 Para onde foi: "near the teto" from 80% of it */
export const PERTO_DO_TETO = 0.8;

/** teto use (1 = all of it) when the category has a teto; null otherwise */
export const usoTeto = (c: CategoriaRX, ref?: CatAnalise): number | null => (ref?.tem_teto && ref.normal > 0 ? c.total / ref.normal : null);

/** 06/12 Para onde foi: spending categories only; over the teto first, then near it, then by amount */
export function ordenarParaOndeFoi(cats: CategoriaRX[], refs: Record<string, CatAnalise>): CategoriaRX[] {
  const peso = (c: CategoriaRX) => { const u = usoTeto(c, refs[c.categoria]); return u == null ? 0 : u > 1 ? 2 : u >= PERTO_DO_TETO ? 1 : 0; };
  return cats.filter((c) => c.total > 0 && !FORA_DO_PESO.has(c.categoria))
    .sort((a, b) => peso(b) - peso(a) || (peso(a) > 0 ? (usoTeto(b, refs[b.categoria]) ?? 0) - (usoTeto(a, refs[a.categoria]) ?? 0) : 0) || b.total - a.total);
}
