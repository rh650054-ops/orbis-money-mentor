/* Homologation build 47 (Rick, 05/12/2026): "tenho que escolher ao certo quais dias vou trabalhar
   sem apagar o outro". Before, a tap fixed only the tapped day while the count of work days stayed
   the same, so the schedule switched another day to compensate. Now the first tap freezes the whole
   schedule as it is shown and flips only the tapped day: the count follows his choice. The + / −
   buttons, once he has picked days, add the strongest day off (dry first) or drop the weakest work
   day, keeping every other choice. */
import type { DiaPlano } from "./cronograma";

type Dia = Pick<DiaPlano, "data" | "trabalha" | "forte" | "unid" | "clima">;

const congelar = (dias: readonly Dia[]) => new Map(dias.map((d) => [d.data, d.trabalha]));

/** Flip only `data`; every other day keeps what the schedule shows. */
export function alternarDiaFixo(dias: readonly Dia[], data: string): Map<string, boolean> {
  const n = congelar(dias);
  const atual = n.get(data);
  if (atual === undefined) return n;
  n.set(data, !atual);
  return n;
}

/** +1: the strongest day off (dry before rain, then the earliest). −1: the weakest work day (fewest units, then the latest). Never below one work day. */
export function ajustarDiasFixos(dias: readonly Dia[], delta: 1 | -1): Map<string, boolean> {
  const n = congelar(dias);
  if (delta === 1) {
    const chuva = (d: Dia) => (d.clima?.tipo === "chuva" ? 1 : 0);
    const alvo = dias.filter((d) => !d.trabalha)
      .sort((a, z) => chuva(a) - chuva(z) || Number(z.forte) - Number(a.forte) || a.data.localeCompare(z.data))[0];
    if (alvo) n.set(alvo.data, true);
  } else {
    const trab = dias.filter((d) => d.trabalha);
    if (trab.length <= 1) return n;
    const alvo = [...trab].sort((a, z) => a.unid - z.unid || z.data.localeCompare(a.data))[0];
    if (alvo) n.set(alvo.data, false);
  }
  return n;
}
