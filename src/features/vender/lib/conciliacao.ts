/* Reconciliation math for the Vender tab. Pure, so every case is tested.
   Rick, 02/01/2027: the parts shown must add up to what was sold:
     vendido = caiu + dinheiro + semForma + falta - sobra
   "caiu" is ONLY what entered the bank. (The old table added the cash to it, so the
   same Saturday said R$ 115 on top and R$ 410 below.) */
import type { DiaConc } from "../types";

const r2 = (v: number) => Math.round(v * 100) / 100;

export interface ContaDoDia {
  /** what the seller sold: his own taps, never the value the bank rewrites at midnight */
  vendido: number;
  /** null = no reading of the bank for this day */
  caiu: number | null;
  dinheiro: number;
  /** VANT Quick sales whose form is still open and that the bank does not explain yet */
  semForma: number;
  falta: number;
  /** the bank shows more than he marked on Pix and card */
  sobra: number;
}

/** Tolerance of R$ 1 for rounding and card fees: below it, neither missing nor left over. */
const limpo = (v: number) => (v < 1 ? 0 : r2(v));

export function contaDoDia(d: DiaConc): ContaDoDia {
  const vendido = r2(d.lancado ?? d.fez);
  const aberto = r2(Math.min(d.sem_forma ?? 0, Math.max(0, vendido - d.dinheiro)));
  if (d.caiu === null) return { vendido, caiu: null, dinheiro: d.dinheiro, semForma: aberto, falta: 0, sobra: 0 };
  const resto = r2(vendido - d.dinheiro - d.caiu);
  // an open form explains the gap before it is called missing: it may have been cash
  const semForma = limpo(Math.min(aberto, Math.max(0, resto)));
  return { vendido, caiu: d.caiu, dinheiro: d.dinheiro, semForma, falta: limpo(resto - semForma), sobra: limpo(-resto) };
}

/** Every sales bank stopped sending: from the last reading on, a day with nothing in the bank is
 *  unknown (null), not "missing". `ultima` = last reading, null = never read. */
export function marcarSemLeitura(dias: DiaConc[], ultima: string | null): DiaConc[] {
  const desde = ultima ? new Date(ultima).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) : "";
  return dias.map((d) => (d.dia >= desde && d.caiu === 0 ? { ...d, caiu: null } : d));
}

/** The hero shows today, or yesterday while yesterday's Foco is the latest one. */
export function diaDoHeroi(dias: DiaConc[], hoje: string): DiaConc {
  const ontem = new Date(`${hoje}T12:00:00Z`);
  ontem.setUTCDate(ontem.getUTCDate() - 1);
  const dOntem = ontem.toISOString().slice(0, 10);
  const h = dias.find((d) => d.dia === hoje);
  if (h && h.fez > 0) return h;
  const o = dias.find((d) => d.dia === dOntem);
  if (o && o.fez > 0) return o;
  return h ?? { dia: hoje, fez: 0, dinheiro: 0, caiu: 0, depois: 0, pessoal: 0, qtd: 0, conferido: false };
}

/** Totals of the week. Each day keeps its own missing and left-over money: what is left
 *  over on one day never hides what is missing on another (it used to). */
export function resumoSemana(dias: DiaConc[]) {
  const contas = dias.filter((d) => d.fez > 0).map(contaDoDia);
  const semLeitura = (c: ContaDoDia) => (c.caiu === null ? Math.max(0, c.vendido - c.dinheiro - c.semForma) : 0);
  const soma = (f: (c: ContaDoDia) => number) => r2(contas.reduce((s, c) => s + f(c), 0));
  return {
    vendido: soma((c) => c.vendido), caiu: soma((c) => c.caiu ?? 0), dinheiro: soma((c) => c.dinheiro),
    semForma: soma((c) => c.semForma), falta: soma((c) => c.falta), sobra: soma((c) => c.sobra), semLeitura: soma(semLeitura), dias: contas.length,
  };
}
