/* Extra hint under the hero, only when something is missing: the money may be in an
   account marked personal. */
import type { DiaConc } from "../types";
import { contaDoDia } from "./conciliacao";
import { reais } from "./textos";

export function dicasDoDia(d: DiaConc): string[] {
  if (contaDoDia(d).falta < 1 || d.pessoal < 1) return [];
  return [`${reais(d.pessoal)} caíram numa conta Pessoal. Se era venda, mude pra Trabalho.`];
}
