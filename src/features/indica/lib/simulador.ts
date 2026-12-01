import type { Precos } from "../types";

export type PlanoSim = "essencial" | "pro_mensal" | "pro_anual";

export const PLANOS_SIM: { id: PlanoSim; nome: string }[] = [
  { id: "essencial", nome: "Essencial" },
  { id: "pro_mensal", nome: "Pro" },
  { id: "pro_anual", nome: "Anual" },
];

const centavos = (v: number) => Math.round(v * 100) / 100;

/** Commission of one referral at the current price (the server uses what was really paid). */
export function comissaoPorIndicacao(precos: Precos, plano: PlanoSim, pct: number): number {
  return centavos((precos[plano] * pct) / 100);
}

export function simular(precos: Precos, plano: PlanoSim, pct: number, quantidade: number): number {
  const q = Math.max(0, Math.floor(quantidade));
  return centavos(comissaoPorIndicacao(precos, plano, pct) * q);
}
