/* 02/01/2027 (Rick): VANT Quick never asks how the customer paid. Those sales stay "sem forma" until
   the day is closed: with a bank the Pix and the card come from it (locked) and only the cash is typed;
   with no bank the seller says the three, and nothing is guessed as Pix (Rick, 02/01). Pure math, shared by the closing of today
   and by the question about a day left open. Nothing here ever creates a sale. */
import { emCentavos, faltou, sobra } from "@/shared/lib/dinheiro";

export interface VendaDoDia { amount?: number | string | null; method?: string | null; forma_aberta?: boolean | null }

/** What VANT Quick registered without a form. */
export const somaSemForma = (vendas: VendaDoDia[]) =>
  emCentavos(vendas.reduce((t, v) => t + (v.forma_aberta ? Number(v.amount) || 0 : 0), 0));

/** Cash already chosen sale by sale in the app (a tip is cash too). */
export const somaDinheiroMarcado = (vendas: VendaDoDia[]) =>
  emCentavos(vendas.reduce((t, v) => t + (!v.forma_aberta && ["dinheiro", "gorjeta"].includes(v.method ?? "dinheiro") ? Number(v.amount) || 0 : 0), 0));

export interface ContaDoDinheiro {
  /** what the bank showed (Pix + card machine) */
  caiu: number;
  /** sold - cash - what the bank showed: may still arrive, or was not paid */
  falta: number;
  /** cash + bank above what was sold: said, never turned into a sale */
  sobra: number;
  /** the cash alone (with the card) is above what was sold: it cannot be saved */
  passou: number;
}

export function contaDoDinheiro(c: { vendeu: number; dinheiro: number; cartao: number; caiu: number }): ContaDoDinheiro {
  const entrou = c.dinheiro + c.caiu;
  return {
    caiu: c.caiu,
    falta: emCentavos(faltou(c.vendeu, entrou)),
    sobra: emCentavos(Math.max(0, sobra(entrou, c.vendeu))),
    passou: emCentavos(Math.max(0, sobra(c.dinheiro + c.cartao, c.vendeu))),
  };
}

/** How the day was received, typed by the seller who has no bank reading it. */
export interface Formas { pix: number; cartao: number; dinheiro: number }

export const somaFormas = (f: Formas) => emCentavos(f.pix + f.cartao + f.dinheiro);

/** What is still to be said until the total sold, or what passed it. Never becomes a sale. */
export const contaDasFormas = (vendeu: number, f: Formas) => ({
  falta: emCentavos(faltou(vendeu, somaFormas(f))),
  passou: emCentavos(Math.max(0, sobra(somaFormas(f), vendeu))),
});
