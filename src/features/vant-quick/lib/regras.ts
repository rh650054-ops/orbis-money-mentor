import type { Atividade, FaseQuick, Mes, Painel } from "../types";

const limitar = (x: number) => Math.min(1, Math.max(0, x));
const reais = (x: number) => Math.round(x * 100) / 100;

/** The day as the performance widget shows it. */
export function painelDoDia(d: { conta: string; data: string; faturamento: number; meta: number; vendas: number; abordagens: number; agora: number }): Painel {
  const faturamento = reais(Math.max(0, d.faturamento));
  const meta = reais(Math.max(0, d.meta));
  return {
    conta: d.conta, data: d.data, faturamento, meta,
    restante: reais(Math.max(0, meta - faturamento)),
    progresso: meta > 0 ? limitar(faturamento / meta) : 0,
    vendas: Math.max(0, d.vendas), abordagens: Math.max(0, d.abordagens),
    conversao: d.abordagens > 0 ? limitar(d.vendas / d.abordagens) : null,
    atualizadoEm: d.agora,
  };
}

/** The current block as the Live Activity shows it; null when there is no block to show. */
export function atividadeDoBloco(d: {
  conta: string; inicio: Date | null; fim: Date | null; bloco: number; totalBlocos: number;
  faturamentoBloco: number; metaHora: number; vendasBloco: number; pausado: boolean;
  faturamentoDia: number; metaDia: number; vendasDia: number; abordagensDia: number; rapidaValor: number | null;
  sessao?: string | null; fase?: FaseQuick; ate?: Date | null;
}): Atividade | null {
  if (!d.inicio || !d.fim || d.fim.getTime() <= d.inicio.getTime()) return null;
  return {
    conta: d.conta, inicio: d.inicio.getTime(), fim: d.fim.getTime(), bloco: d.bloco + 1, totalBlocos: Math.max(d.bloco + 1, d.totalBlocos),
    faturamentoBloco: reais(Math.max(0, d.faturamentoBloco)), metaHora: reais(Math.max(0, d.metaHora)),
    vendasBloco: Math.max(0, d.vendasBloco), pausado: d.pausado,
    faturamentoDia: reais(Math.max(0, d.faturamentoDia)), metaDia: reais(Math.max(0, d.metaDia)),
    vendasDia: Math.max(0, d.vendasDia), abordagensDia: Math.max(0, d.abordagensDia),
    rapidaValor: d.rapidaValor !== null && d.rapidaValor > 0 ? reais(d.rapidaValor) : null,
    sessao: d.sessao ?? null,
    ...(d.fase ? { fase: d.fase, ate: d.ate ? d.ate.getTime() : null } : {}),
  };
}

const SEMANA = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Month goal widget payload. `vendidoPorDia` = sold per Brazil date of THIS month (YYYY-MM-DD → R$).
    Working days come from the profile (`working_days`); none set = every day, like the Home.
    02/12 (Rick): with an active profit mission ("lucro no bolso") the goal is the revenue the mission
    asks for and the days are the mission's work days — the same swap the month card does (mesPelaMissao). */
export function mesDoWidget(d: { conta: string; hoje: string; meta: number | null; diasTrabalho: string[] | null;
  vendidoPorDia: Record<string, number>; agora: number;
  missao?: { faturamento: number; alvo: number; folgas: Map<string, boolean> } | null }): Mes {
  const mes = d.hoje.slice(0, 7);
  let ateOntem = 0, doDia = 0;
  for (const [dia, v] of Object.entries(d.vendidoPorDia)) {
    if (dia.slice(0, 7) !== mes) continue;
    if (dia < d.hoje) ateOntem += Math.max(0, v); else if (dia === d.hoje) doDia += Math.max(0, v);
  }
  const dias = (d.diasTrabalho ?? []).map((n) => SEMANA.indexOf(n) + 1).filter((n) => n >= 1);
  return {
    conta: d.conta, mes, dia: d.hoje, ateOntem: reais(ateOntem), doDia: reais(doDia),
    meta: reais(Math.max(0, d.missao ? d.missao.faturamento : d.meta ?? 0)),
    diasTrabalho: dias.length ? [...new Set(dias)].sort() : [1, 2, 3, 4, 5, 6, 7],
    ...(d.missao ? {
      datasTrabalho: [...d.missao.folgas.entries()].filter(([dia, t]) => t && dia >= d.hoje).map(([dia]) => dia).sort(),
      lucroAlvo: reais(d.missao.alvo),
    } : {}),
    atualizadoEm: d.agora,
  };
}

/** The DEFCON phase as the lock screen names it; null = no session on (the Live Activity ends). */
export function faseDoDefcon(phase: string): FaseQuick | null {
  switch (phase) {
    case "running": return "bloco";
    case "block_report": return "relatorio";
    case "break": return "intervalo";
    case "lunch_pause": return "pausa";
    case "finished": case "abandoned": return "encerrado";
    default: return null;
  }
}
