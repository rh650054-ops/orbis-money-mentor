/* The Saturday war: every clan in one ranking, the biggest total sold on the day wins. The race shows 5 of them. */
import { somaDias } from "./semana";
import type { ClaGuerra, Guerra } from "../types";

/** 5 clans around mine; without mine, the first 5. */
export function janela(clas: ClaGuerra[]): ClaGuerra[] {
  const eu = Math.max(0, clas.findIndex((c) => c.meu));
  const de = Math.max(0, Math.min(clas.length - 5, eu - 2));
  return clas.slice(de, de + 5);
}
/** 0 (last) .. 1 (first) for each car: the distance follows the dispute, with a minimum gap so the order stays clear. */
export function alturas(totais: number[]): number[] {
  if (totais.length < 2) return totais.map(() => 0.5);
  const vao = 0.115, max = totais[0]!, min = totais[totais.length - 1]!;
  const t = totais.map((v) => (v - min) / Math.max(1, max - min));
  for (let i = 1; i < t.length; i++) t[i] = Math.min(t[i]!, t[i - 1]! - vao);
  t[t.length - 1] = Math.max(0, t[t.length - 1]!);
  for (let i = t.length - 2; i >= 0; i--) t[i] = Math.max(t[i]!, t[i + 1]! + vao);
  const topo = Math.max(1, t[0]!);
  return t.map((v) => v / topo);
}
/** My car always runs in the middle lane; the other four share the rest. */
export function faixas(clas: ClaGuerra[], j: ClaGuerra[]): number[] {
  const outros = clas.filter((c) => !c.meu);
  return j.map((c) => (c.meu ? 2 : j.some((x) => x.meu) ? [0, 1, 3, 4][outros.indexOf(c) % 4]! : j.indexOf(c)));
}
export function resumoGuerra(g: Guerra) {
  const i = g.clas.findIndex((c) => c.meu), eu = g.clas[i], alvo = i > 0 ? g.clas[i - 1] : undefined, atras = g.clas[i + 1];
  return { eu, alvo, atras, falta: eu && alvo ? Math.max(0, alvo.total - eu.total) : 0 };
}
export const diasPraGuerra = (g: Guerra, hoje: string) => { let n = 0; while (n < 7 && somaDias(hoje, n) < g.sabado) n++; return n; };
