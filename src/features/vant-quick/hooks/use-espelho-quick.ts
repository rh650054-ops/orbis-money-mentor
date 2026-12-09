import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { quick, temQuick } from "../api/ponte";
import { quickKeys } from "../api/credencial";
import { lerConfig } from "../lib/memoria";
import { atividadeDoBloco, faseDoDefcon, painelDoDia } from "../lib/regras";

/** The DEFCON numbers VANT Quick mirrors (from useDefconChallenge). */
export interface DefconParaEspelho {
  /** true while the DEFCON is (re)loading its session: its numbers and phase are not real yet */
  loading: boolean;
  phase: string;
  totalSold: number;
  dailyGoal: number;
  totalSalesCount: number;
  totalApproaches: number;
  currentBlockIndex: number;
  blocks: { achieved_amount?: number; target_amount?: number }[];
  blockStartedAt: Date | null;
  blockEndTime: Date | null;
  blockSalesCount: number;
  /** today's DEFCON session: a late server answer of another session never updates this one */
  sessionId?: string | null;
  /** when the break between blocks / the pause ends (their countdowns on the lock screen) */
  breakEndsAt?: Date | null;
  lunchEndsAt?: Date | null;
}

/** Keeps the performance widget and the DEFCON Live Activity in step with the real session.
    The Live Activity exists only while a DEFCON session is on (block or pause) and ends with it. */
export function useEspelhoQuick(conta: string | null, d: DefconParaEspelho) {
  const tempo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qc = useQueryClient();
  useEffect(() => {
    // while loading, totals are 0 and phase is "idle" by default: mirroring them would blank the
    // widget and end the Live Activity every time the DEFCON screen opens or comes back (build 29)
    if (!temQuick() || !conta || d.loading) return;
    if (tempo.current) clearTimeout(tempo.current);
    // a few changes in a row (a sale = money, count and approach) become one widget update
    tempo.current = setTimeout(() => {
      void quick.salvarPainel(painelDoDia({
        conta, data: getBrazilDate(), faturamento: d.totalSold, meta: d.dailyGoal,
        vendas: d.totalSalesCount, abordagens: d.totalApproaches, agora: Date.now(),
      }));
      // 02/12 (Rick): the "Meta do mês" widget re-reads the month too, at once: a sale, or a DEFCON
      // ended and reset (its day goes back to zero), never waits for the 5-minute refresh
      void qc.invalidateQueries({ queryKey: [...quickKeys.byUser(conta), "mes"] });
    }, 800);
    return () => { if (tempo.current) clearTimeout(tempo.current); };
  }, [conta, d.loading, d.totalSold, d.dailyGoal, d.totalSalesCount, d.totalApproaches, qc]);

  const bloco = d.blocks[d.currentBlockIndex];
  const inicio = d.blockStartedAt?.getTime() ?? null, fim = d.blockEndTime?.getTime() ?? null;
  const ate = d.phase === "break" ? d.breakEndsAt?.getTime() ?? null : d.phase === "lunch_pause" ? d.lunchEndsAt?.getTime() ?? null : null;
  useEffect(() => {
    if (!temQuick() || !conta || d.loading) return;
    const fase = faseDoDefcon(d.phase);
    if (!fase) { void quick.encerrarAtividade(); return; }
    const a = atividadeDoBloco({
      conta, inicio: inicio ? new Date(inicio) : null, fim: fim ? new Date(fim) : null, bloco: d.currentBlockIndex, totalBlocos: d.blocks.length,
      faturamentoBloco: bloco?.achieved_amount ?? 0, metaHora: bloco?.target_amount ?? 0, vendasBloco: d.blockSalesCount, pausado: d.phase !== "running",
      faturamentoDia: d.totalSold, metaDia: d.dailyGoal, vendasDia: d.totalSalesCount, abordagensDia: d.totalApproaches,
      rapidaValor: lerConfig(conta)?.valor ?? null, sessao: d.sessionId ?? null, fase, ate: ate ? new Date(ate) : null,
    });
    // DEFCON over: the lock screen shows the day's result for a few minutes, then leaves by itself
    if (fase === "encerrado") { void quick.encerrarAtividade(a); return; }
    if (a) void quick.atualizarAtividade(a);
  }, [conta, d.loading, d.phase, d.currentBlockIndex, d.blocks.length, bloco?.achieved_amount, bloco?.target_amount, d.blockSalesCount, inicio, fim, ate,
      d.totalSold, d.dailyGoal, d.totalSalesCount, d.totalApproaches, d.sessionId]);
}
