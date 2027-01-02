/* 02/01/2027 (Rick): VANT Quick never asks how the customer paid. Those sales stay "sem forma" until
   the seller types the cash of the day; the rest is Pix. Pure math, shared by the closing of today
   and by the question about a day left open. Nothing here ever creates a sale. */
import { emCentavos, faltou, sobra } from "@/shared/lib/dinheiro";

export interface VendaDoDia { amount?: number | string | null; method?: string | null; forma_aberta?: boolean | null }

/** What VANT Quick registered without a form. */
export const somaSemForma = (vendas: VendaDoDia[]) =>
  emCentavos(vendas.reduce((t, v) => t + (v.forma_aberta ? Number(v.amount) || 0 : 0), 0));

/** Cash already chosen sale by sale in the app (a tip is cash too). */
export const somaDinheiroMarcado = (vendas: VendaDoDia[]) =>
  emCentavos(vendas.reduce((t, v) => t + (!v.forma_aberta && ["dinheiro", "gorjeta"].includes(v.method ?? "dinheiro") ? Number(v.amount) || 0 : 0), 0));

/* Sellers with no bank (proposed to Rick on 02/01, his answer pending): the cash is typed and the rest
   is treated as Pix received. To ask for the Pix too, turn this off: what is missing becomes calote,
   as in the days with no VANT Quick sale. */
export const SEM_BANCO_RESTO_VIRA_PIX = true;

export interface ContaDoDinheiro {
  /** what the bank showed (Pix + card machine), or null with no bank */
  caiu: number | null;
  /** sold - cash - what the bank showed: may still arrive, or was not paid */
  falta: number;
  /** cash + bank above what was sold: said, never turned into a sale */
  sobra: number;
  /** the cash alone (with the card) is above what was sold: it cannot be saved */
  passou: number;
}

export function contaDoDinheiro(c: { vendeu: number; dinheiro: number; cartao: number; caiu: number | null }): ContaDoDinheiro {
  const entrou = c.dinheiro + (c.caiu ?? c.cartao);
  return {
    caiu: c.caiu,
    falta: emCentavos(faltou(c.vendeu, entrou)),
    sobra: emCentavos(Math.max(0, sobra(entrou, c.vendeu))),
    passou: emCentavos(Math.max(0, sobra(c.dinheiro + c.cartao, c.vendeu))),
  };
}
