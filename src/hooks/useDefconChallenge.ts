import { marcarFimDoDia } from "@/features/constancia";
import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  aplicarLivroNosBlocos, apagarVendaDoLivro, contadoresDoLivro, guardarLancamento, lancamentosPendentes,
  marcarSessaoLivro, redistribuirBloco, usaLivro, vendasDoLivro, avisarRecusadosNaoVistos,
} from "@/shared/lib/livro-defcon";
import { faseAoVoltar, marcarPausa } from "@/shared/lib/pausa-do-bloco";
import { avisar } from "@/shared/lib/avisar";
import { garantirPlanoDoDia } from "@/shared/lib/plano-do-dia";
import { getBrazilDate, getBrazilDateDaysAgo, getBrazilTime } from "@/shared/lib/date-utils";
import { celebrationSounds } from "@/shared/lib/celebration-sounds";
import { blocoEncerrado, preparar as prepararSom, vendaSalva } from "@/shared/lib/feedback-venda";
import { syncBlocksToDailySales } from "@/utils/syncDailySales";
import { addOfflineRecord } from "@/shared/lib/offline-db";
import {
  novaLinhaVenda, guardarVendaOffline, guardarTotalSessaoOffline, apagarVendaOffline, type LinhaVenda,
} from "@/shared/lib/venda-offline";
import { enviarFila } from "@/shared/lib/offline-sync";
import {
  temSinal, filaAtualizar, filaContadoresBloco, lerFilaDoDia, aplicarFilaNosBlocos, juntarVendas,
  salvarRetrato, lerRetrato, retratoValido, contarPendentes, type TabelaFila,
} from "@/shared/lib/fila-defcon";

const BLOCK_DURATION = 60 * 60; // 60 minutes
const BREAK_DURATION = 5 * 60;  // 5 minutes

export type DefconPhase = "idle" | "running" | "break" | "block_report" | "finished" | "abandoned" | "lunch_pause";
/** Motivo da pausa (Rick, 11/09): banheiro e conversar são "até eu voltar"; almoço tem tempo escolhido. */
export type MotivoPausa = "banheiro" | "conversar" | "almoco";
/** Teto de segurança (min) das pausas abertas — se esquecer de voltar, o desafio retoma sozinho. */
export const TETO_PAUSA_MIN: Record<MotivoPausa, number> = { banheiro: 30, conversar: 90, almoco: 120 };

export interface DefconBlock {
  id: string;
  hour_index: number;
  hour_label: string;
  target_amount: number;
  achieved_amount: number;
  is_completed: boolean;
  valor_dinheiro: number;
  valor_cartao: number;
  valor_pix: number;
  valor_calote: number;
  valor_gorjeta: number;
}

export interface BlockReportData {
  blockIndex: number;
  approaches: number;
  sales: number;
  soldAmount: number;
}

/**
 * Offline: enfileira o ESTADO ABSOLUTO de um bloco no celular pra subir quando a
 * conexao voltar. Idempotente — a fila usa o id do bloco como chave e syncSaleRecord
 * faz upsert com valores absolutos, entao re-aplicar (ou aplicar 2x) NUNCA duplica dinheiro.
 */
async function queueBlockOffline(
  block: {
    id: string; hour_index: number; hour_label: string; target_amount: number;
    achieved_amount: number; valor_dinheiro: number; valor_cartao: number;
    valor_pix: number; valor_calote: number; valor_gorjeta: number;
  },
  userId: string,
  planId: string | null,
  planDate?: string,
) {
  try {
    await addOfflineRecord("pending_sales", {
      id: block.id,
      store: "pending_sales",
      data: {
        block_id: block.id,
        user_id: userId,
        plan_id: planId ?? "",
        plan_date: planDate ?? "",
        hour_index: block.hour_index,
        hour_label: block.hour_label,
        target_amount: block.target_amount,
        achieved_amount: block.achieved_amount,
        valor_dinheiro: block.valor_dinheiro,
        valor_cartao: block.valor_cartao,
        valor_pix: block.valor_pix,
        valor_calote: block.valor_calote,
        valor_gorjeta: block.valor_gorjeta,
      },
      created_at: new Date().toISOString(),
      synced: false,
    });
  } catch (e) {
    // IndexedDB indisponivel (aba anonima / storage cheio): resta so o estado otimista da tela.
    avisar.usuario("Sem internet e sem espaço no aparelho: essa venda pode não ficar guardada.", e, "DEFCON: fila offline indisponível");
  }
}

/** Fila offline da venda individual (defcon_sales) + total da sessão. Nunca derruba a venda. */
/** true = the sale is kept in the phone's queue (only then it is announced as a sale) */
async function queueVendaOffline(linha: LinhaVenda | null, totalSessao: number): Promise<boolean> {
  if (!linha) return false;
  try {
    await guardarVendaOffline(linha, totalSessao);
    return true;
  } catch (e) {
    avisar.erro("DEFCON: fila offline da venda indisponível", e);
    return false;
  }
}

// Tempo REALMENTE trabalhado ao encerrar. O wall-clock (fim − início) inclui almoço e
// intervalos, então tem teto. Mas o teto NÃO pode assumir o bloco atual inteiro (60min) —
// senão finalizar 22min dentro da 6ª hora "cravava" em 6h. Teto = blocos COMPLETOS × 60 +
// minutos decorridos no bloco atual (limitado a 60). blockStart = início do bloco atual.
// Arredonda pra centavos. Somar dinheiro em float sem isso acumula ruído binário
// (ex.: 1358.5000000000002) que vai parar no banco e nos relatórios.
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function calcWorkedMinutes(
  startedAtISO: string,
  endedAt: Date,
  blockIndex: number,
  blockStart: Date | null,
): number {
  const wall = Math.round((endedAt.getTime() - new Date(startedAtISO).getTime()) / 60000);
  const elapsedInBlock = blockStart
    ? Math.min(60, Math.max(0, (endedAt.getTime() - blockStart.getTime()) / 60000))
    : 60; // sem info do bloco → assume bloco cheio (fallback conservador)
  const capReal = blockIndex * 60 + elapsedInBlock;
  return Math.max(0, Math.round(Math.min(wall, capReal)));
}

export function useDefconChallenge(userId: string | undefined) {
  const [phase, setPhase] = useState<DefconPhase>("idle");
  const [blocks, setBlocks] = useState<DefconBlock[]>([]);
  const [currentBlockIndex, setCurrentBlockIndex] = useState(0);
  const [dailyGoal, setDailyGoal] = useState(0);
  const [totalSold, setTotalSold] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(BLOCK_DURATION);
  const [breakRemaining, setBreakRemaining] = useState(BREAK_DURATION);
  const [blockStartedAt, setBlockStartedAt] = useState<Date | null>(null);
  const [breakStartedAt, setBreakStartedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const loadingRef = useRef(true);
  loadingRef.current = loading;
  const [hasPlan, setHasPlan] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [lunchPauseUsed, setLunchPauseUsed] = useState(false);
  const [lunchPauseRemaining, setLunchPauseRemaining] = useState(0);
  const [lunchPauseStartedAt, setLunchPauseStartedAt] = useState<Date | null>(null);
  const [lunchPauseDuration, setLunchPauseDuration] = useState(0);
  const [pausaMotivo, setPausaMotivo] = useState<MotivoPausa>("almoco");
  // Linha da pausa em andamento em defcon_pausas (pra fechar com fim/segundos ao voltar).
  const pausaIdRef = useRef<string | null>(null);
  const [pausedBlockRemaining, setPausedBlockRemaining] = useState(0);
  // Tempo trabalhado RECONSTRUÍDO de uma sessão já encerrada (sobrevive ao reload).
  // null = sessão não encerrada -> usa o cálculo ao vivo (currentBlockIndex/remainingSeconds).
  const [workedMinutes, setWorkedMinutes] = useState<number | null>(null);
  // Distância (GPS) salva de uma sessão já encerrada — pra mostrar no reload.
  const [sessionDistance, setSessionDistance] = useState<number>(0);
  
  // Approach & sales tracking per block
  const [blockApproaches, setBlockApproaches] = useState(0);
  const [blockSalesCount, setBlockSalesCount] = useState(0);
  const [totalApproaches, setTotalApproaches] = useState(0);
  const [totalSalesCount, setTotalSalesCount] = useState(0);
  const [blockReportData, setBlockReportData] = useState<BlockReportData | null>(null);

  // Per-sale rows for the current session (additive — aggregates remain source of truth).
  const [sessionSales, setSessionSales] = useState<any[]>([]);
  // Quantas coisas ainda esperam sinal pra subir (tarja da tela) e se abriu sem sinal sem dia guardado.
  const [pendentes, setPendentes] = useState(0);
  const [offlineSemDia, setOfflineSemDia] = useState(false);
  const sessionStartedAtRef = useRef<string | null>(null);
  // Vendas em exclusão — evita estorno em dobro no toque-duplo do X.
  const deletingSalesRef = useRef<Set<string>>(new Set());

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Refs for stable closure access in timer callbacks
  const blocksRef = useRef<DefconBlock[]>([]);
  blocksRef.current = blocks;
  const blockStartedAtRef = useRef<Date | null>(null);
  blockStartedAtRef.current = blockStartedAt;
  const currentBlockIndexRef = useRef(0);
  currentBlockIndexRef.current = currentBlockIndex;
  const sessionIdRef = useRef<string | null>(null);
  sessionIdRef.current = sessionId;
  const totalSoldRef = useRef(0);
  totalSoldRef.current = totalSold;
  const blockApproachesRef = useRef(0);
  blockApproachesRef.current = blockApproaches;
  const blockSalesCountRef = useRef(0);
  blockSalesCountRef.current = blockSalesCount;
  const planIdRef = useRef<string | null>(null);
  const dailyGoalRef = useRef(0);
  // Dia REAL da sessão (na virada de meia-noite pode ser ontem). É pra esse dia que
  // as vendas sincronizam no daily_sales — nunca pro dia do relógio.
  const planDateRef = useRef<string>(getBrazilDate());
  const [sessionDate, setSessionDate] = useState<string | null>(null);
  // Tempo OCIOSO acumulado da sessão (segundos em pausa). Persiste em challenge_sessions.
  const pausedSecondsRef = useRef(0);
  const lunchPauseStartedAtRef = useRef<Date | null>(null);
  lunchPauseStartedAtRef.current = lunchPauseStartedAt;
  const lunchPauseDurationRef = useRef(0);
  lunchPauseDurationRef.current = lunchPauseDuration;

  /* GRAVAR = celular primeiro, servidor depois (19/10/2026). Toda escrita do DEFCON
     entra na fila do aparelho e o carteiro (offline-sync) leva em ordem. Assim nada se
     perde se o sinal estiver fraco ou o app for fechado no meio. */
  const gravar = async (tabela: TabelaFila, id: string, patch: Record<string, unknown>) => {
    await filaAtualizar(tabela, id, patch);
    enviarFila();
  };

  // Soma o tempo (segundos) de uma pausa que acabou de ser encerrada e persiste na sessão.
  const acumularPausa = async (elapsedSeg: number) => {
    const seg = Math.max(0, Math.round(elapsedSeg));
    if (seg <= 0) return;
    pausedSecondsRef.current += seg;
    const sid = sessionIdRef.current;
    if (sid) await gravar("challenge_sessions", sid, { paused_seconds: pausedSecondsRef.current });
  };
  dailyGoalRef.current = dailyGoal;

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const recalcTotal = (blocksData: DefconBlock[]) => {
    // round2 no fim: somar floats sem arredondar acumulava ruído binário e gravava
    // valores como 1358.5000000000002 no banco.
    return round2(blocksData.reduce((sum, b) => {
      return sum + (b.valor_dinheiro || 0) + (b.valor_cartao || 0) + (b.valor_pix || 0) + (b.valor_calote || 0);
    }, 0));
  };

  const completeChallenge = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    clearTimer();

    // Save current block approaches to challenge_blocks before finishing (and close the block)
    await saveBlockApproaches(sid, currentBlockIndexRef.current, blockApproachesRef.current, undefined, true);

    const endedAt = new Date();
    // total_sold NÃO vai aqui (03/10): já foi somado venda a venda.
    // Tempo trabalhado AO VIVO — blocos completos + parcial do bloco atual (sem cravar hora cheia).
    const inicio = sessionStartedAtRef.current;
    const worked = inicio ? calcWorkedMinutes(inicio, endedAt, currentBlockIndexRef.current, blockStartedAtRef.current) : null;
    if (worked != null) setWorkedMinutes(worked);
    await gravar("challenge_sessions", sid, {
      status: "completed", ended_at: endedAt.toISOString(), ...(worked != null ? { worked_minutes: worked } : {}),
    });
    // 05/11: finishing all the blocks also ends the day (before, only "Encerrar" lit the flame)
    marcarFimDoDia(userId);

    setPhase("finished");
  }, [clearTimer]);

  /* BUG (Rick, 11/09): ended_at NUNCA era gravado em challenge_blocks — 1.319 blocos
     dos últimos 14 dias sem fim. Sem isso a trilha "Blocos de hoje" do Foco via
     todo bloco como "rodando" pra sempre. `fechar` grava a hora em que o bloco acabou. */
  const saveBlockApproaches = async (sid: string, blockIdx: number, approaches: number, sales?: number, fechar = false) => {
    if (!userId) return;
    // Upsert ATÔMICO — depende da constraint única (session_id, block_index).
    // O método antigo usava .maybeSingle(), que retorna erro/null quando há 2+ linhas:
    // bastava uma corrida inicial criar 2 linhas pro mesmo bloco e, a partir daí,
    // cada novo save reinseria uma linha (cascata) — foi o que inflou as abordagens (286).
    const payload: any = {
      session_id: sid,
      user_id: userId,
      block_index: blockIdx,
      approaches_count: approaches,
    };
    if (sales !== undefined) payload.sales_count = sales;
    // livro-razão: os contadores são do servidor; aqui só fechar o bloco interessa
    if (usaLivro(sid)) {
      if (!fechar) return;
      delete payload.approaches_count;
      delete payload.sales_count;
    }
    if (fechar) { payload.ended_at = new Date().toISOString(); payload.status = "done"; }
    // celular primeiro (valor absoluto, o último vence), o carteiro faz o upsert
    await filaContadoresBloco(payload);
    enviarFila();
  };

  // Carrega as vendas-linha (defcon_sales) da sessão atual em ordem cronológica.
  // Aditivo: alimenta a UI de detalhe por venda; os agregados continuam sendo a verdade.
  const loadSessionSales = useCallback(async (sid?: string | null) => {
    const id = sid ?? sessionIdRef.current;
    if (!id) {
      setSessionSales([]);
      return;
    }
    const [{ data, error }, fila, livro] = await Promise.all([
      supabase.from("defcon_sales").select("*").eq("session_id", id).order("created_at", { ascending: true }),
      lerFilaDoDia(planIdRef.current, id),
      lancamentosPendentes({ sessao: id }),
    ]);
    const daFila = [...fila.vendas, ...vendasDoLivro(livro, userId ?? "")];
    // uma venda apagada que ainda não subiu o "apagar" não volta pra lista
    const apagando = new Set(livro.filter((l) => l.tipo === "apagar_venda").map((l) => l.id));
    const fora = <T extends { id?: unknown }>(v: T[]) => v.filter((x) => !apagando.has(String(x.id)));
    // sem sinal: mantém a lista que já está na tela + o que está na fila
    if (error) { setSessionSales((prev) => fora(juntarVendas(prev, daFila))); return; }
    setSessionSales(fora(juntarVendas(data || [], daFila)));
  }, []);

  const advanceToNextBlock = useCallback(async () => {
    const nextIdx = currentBlockIndexRef.current + 1;
    const blks = blocksRef.current;
    const sid = sessionIdRef.current;

    if (nextIdx >= blks.length) {
      await completeChallenge();
      return;
    }

    const nextBlock = blks[nextIdx];
    if (!nextBlock) return;
    const startTime = new Date();

    await gravar("hourly_goal_blocks", nextBlock.id, { timer_status: "running", timer_started_at: startTime.toISOString() });
    if (sid) await gravar("challenge_sessions", sid, { current_block_index: nextIdx });

    // Reset block-level counters
    setBlockApproaches(0);
    setBlockSalesCount(0);

    setCurrentBlockIndex(nextIdx);
    setBlockStartedAt(startTime);
    setRemainingSeconds(BLOCK_DURATION);
    setPhase("running");
  }, [completeChallenge]);

  const handleBlockTimeUp = useCallback(async () => {
    const idx = currentBlockIndexRef.current;
    const blks = blocksRef.current;
    const currentBlock = blks[idx];
    const sid = sessionIdRef.current;
    const abordagens = blockApproachesRef.current; // read before the writes below: the next block resets it

    // Block over: its own sound and haptic, once per block (09/12). On the iPhone, a block that
    // ended while the app was away was already announced by the scheduled notification.
    const iniciou = blockStartedAtRef.current;
    blocoEncerrado({ chave: `${sid ?? "sem-sessao"}:${idx}`, fimMs: iniciou ? iniciou.getTime() + BLOCK_DURATION * 1000 : null });

    // Calculate block sold amount
    const blockSold = currentBlock
      ? (currentBlock.valor_dinheiro + currentBlock.valor_cartao + currentBlock.valor_pix + currentBlock.valor_calote)
      : 0;

    // Show block report before break/finish
    setBlockReportData({
      blockIndex: idx,
      approaches: blockApproachesRef.current,
      sales: blockSalesCountRef.current,
      soldAmount: blockSold,
    });

    clearTimer();
    setPhase("block_report");

    // the report is already on the screen: a slow or failed write never holds it back
    if (currentBlock) await gravar("hourly_goal_blocks", currentBlock.id, { is_completed: true, timer_status: "finalizado" });
    // Save approaches for this block (and close it: the hour is over)
    if (sid) await saveBlockApproaches(sid, idx, abordagens, undefined, true);
  }, [clearTimer]);

  const dismissBlockReport = useCallback(async () => {
    const idx = currentBlockIndexRef.current;
    const blks = blocksRef.current;

    // Totals are already accumulated in real-time via addSale/addApproach
    // No need to add blockSalesCount again — it's already in totalSalesCount

    if (idx + 1 >= blks.length) {
      await completeChallenge();
    } else {
      const now = new Date();
      const sid = sessionIdRef.current, inicio = blockStartedAtRef.current;
      if (sid && inicio) marcarPausa({ sessao: sid, bloco: idx, inicio: inicio.getTime(), desde: now.getTime() });
      setBreakStartedAt(now);
      setBreakRemaining(BREAK_DURATION);
      setPhase("break");
    }
  }, [completeChallenge]);

  /* The hour ended with the app closed or away: the same report as with the app open (the break used
     to open instead when the app came back within 5 minutes). */
  const voltarAoBloco = useCallback((sid: string | null, bloco: number, iniciou: Date) => {
    const v = faseAoVoltar(sid, bloco, iniciou.getTime());
    setBlockStartedAt(iniciou);
    setRemainingSeconds(v.fase === "running" ? v.restam : 0);
    if (v.fase === "break") { setBreakStartedAt(new Date(v.desde)); setBreakRemaining(v.restam); }
    if (v.fase === "block_report") setBlockReportData(null); // the effect below closes the block and fills it
    setPhase(v.fase);
  }, []);
  useEffect(() => {
    if (phase === "block_report" && !blockReportData && !loading) void handleBlockTimeUp();
  }, [phase, blockReportData, loading, handleBlockTimeUp]);

  /* SEM SINAL: reabre o DEFCON do RETRATO guardado no celular (+ o que está na fila).
     Devolve false se não tem retrato de hoje — aí a tela oferece o DEFCON offline. */
  const restaurarDoRetrato = useCallback(async (): Promise<boolean> => {
    if (!userId) return false;
    const hoje = getBrazilDate();
    const madrugada = (parseInt(getBrazilTime().slice(0, 2), 10) || 0) < 6;
    const r = lerRetrato(userId);
    if (!retratoValido(r, hoje, getBrazilDateDaysAgo(1), madrugada)) return false;
    const fila = await lerFilaDoDia(r.planId, r.sessionId);
    const blocos = aplicarFilaNosBlocos(r.blocos, fila.blocos);
    planIdRef.current = r.planId;
    planDateRef.current = r.data;
    sessionStartedAtRef.current = r.sessionStartedAt;
    setSessionDate(r.data);
    setHasPlan(true);
    setDailyGoal(r.dailyGoal);
    setBlocks(blocos);
    setTotalSold(recalcTotal(blocos));
    setSessionId(r.sessionId);
    setCurrentBlockIndex(r.blocoAtual);
    const contAtual = fila.contadores.get(r.blocoAtual);
    setBlockApproaches(contAtual?.approaches_count ?? r.abordagensBloco);
    setBlockSalesCount(contAtual?.sales_count ?? r.vendasBloco);
    setTotalApproaches(r.abordagensTotal);
    setTotalSalesCount(r.vendasTotal);
    setSessionSales((prev) => juntarVendas(prev, fila.vendas));
    const iniciou = r.blocoIniciouEm ? new Date(r.blocoIniciouEm) : null;
    if (r.fase === "lunch_pause" && r.pausaIniciouEm) {
      const ini = new Date(r.pausaIniciouEm);
      setLunchPauseStartedAt(ini);
      setLunchPauseDuration(r.pausaDuracao);
      setLunchPauseRemaining(Math.max(0, r.pausaDuracao - Math.floor((Date.now() - ini.getTime()) / 1000)));
      setPausedBlockRemaining(r.blocoRestanteNaPausa);
      setLunchPauseUsed(true);
      setPhase("lunch_pause");
    } else if (["running", "break", "block_report"].includes(r.fase) && iniciou) {
      // o relógio continua de onde o bloco começou (igual ao carregar com sinal)
      voltarAoBloco(r.sessionId, r.blocoAtual, iniciou);
    } else {
      setPhase(r.fase === "finished" || r.fase === "abandoned" ? (r.fase as DefconPhase) : "idle");
    }
    setOfflineSemDia(false);
    setLoading(false);
    return true;
  }, [userId, voltarAoBloco]);

  // Load today's plan and blocks
  const carregando = useRef(false);
  const loadDataInterno = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setWorkedMinutes(null); // recalculado abaixo só p/ sessões já encerradas

    // SEM SINAL DE VERDADE (teste de 4s, não o aviso do celular): nada de 15 consultas
    // penduradas. Reabre do retrato; sem retrato, a tela oferece o DEFCON offline.
    if (!(await temSinal())) {
      if (await restaurarDoRetrato()) return;
      setOfflineSemDia(true);
      setHasPlan(false);
      setLoading(false);
      return;
    }
    setOfflineSemDia(false);

    const today = getBrazilDate();

    // VIRADA DE MEIA-NOITE — checa PRIMEIRO se existe uma sessão ainda ATIVA de ONTEM
    // (vendedor virou o dia com o DEFCON rodando). Se existir, ELA manda: o desafio
    // continua valendo pro dia dela até o vendedor ENCERRAR; só depois o DEFCON do
    // novo dia começa. Antes essa checagem só rodava quando o plano de hoje não
    // existia — como o Hub cria o plano de hoje sozinho, a sessão de ontem ficava
    // órfã e o vendedor "perdia" o desafio na virada (bug real relatado).
    // REGRA DA MADRUGADA: a continuação só vale até as 6h. Depois disso, uma sessão
    // de ontem ainda aberta é FECHADA sozinha — senão as vendas da TARDE do dia 26
    // cairiam no dia 25 (a confusão que queremos evitar). Fechou, o dia novo começa limpo.
    const horaBR = parseInt(getBrazilTime().slice(0, 2), 10) || 0;
    const dentroDaMadrugada = horaBR < 6;

    // Fecha uma sessão velha que ficou aberta (estima o fim pelo último bloco iniciado).
    const fecharSessaoVelha = async (s: any) => {
      const { data: blks } = await supabase
        .from("hourly_goal_blocks")
        .select("timer_started_at")
        .eq("plan_id", (await supabase.from("daily_goal_plans").select("id").eq("user_id", userId).eq("date", s.date).maybeSingle()).data?.id ?? "")
        .not("timer_started_at", "is", null)
        .order("timer_started_at", { ascending: false })
        .limit(1);
      const lastStart = blks?.[0]?.timer_started_at ? new Date(blks[0].timer_started_at) : null;
      const endedAt = lastStart ? new Date(lastStart.getTime() + 60 * 60000) : new Date(s.date + "T23:59:00");
      const worked = s.started_at
        ? calcWorkedMinutes(s.started_at, endedAt, Number(s.current_block_index) || 0, lastStart)
        : null;
      await supabase
        .from("challenge_sessions")
        .update({ status: "completed", ended_at: endedAt.toISOString(), ...(worked != null ? { worked_minutes: worked } : {}) } as never)
        .eq("id", s.id);
    };

    let effectiveDate = today;
    let carriedSession: any = null;
    {
      const ontem = getBrazilDateDaysAgo(1);
      const { data: activeSession } = await supabase
        .from("challenge_sessions")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .is("ended_at", null)
        .eq("date", ontem)
        .maybeSingle();
      if (activeSession) {
        if (dentroDaMadrugada) {
          carriedSession = activeSession;
          effectiveDate = activeSession.date;
        } else {
          await fecharSessaoVelha(activeSession);
        }
      }
    }

    let { data: planData } = await supabase
      .from("daily_goal_plans")
      .select("id, daily_goal, date")
      .eq("user_id", userId)
      .eq("date", effectiveDate)
      .maybeSingle();

    // Fallback: sem plano de hoje e sem sessão de ontem, mas há sessão ativa antiga.
    // Só continua se for de ONTEM e ainda na madrugada; senão fecha (evita ressuscitar
    // sessão esquecida dias depois).
    if (!planData && !carriedSession) {
      const { data: activeSession } = await supabase
        .from("challenge_sessions")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .is("ended_at", null)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (activeSession) {
        const ehDeOntem = activeSession.date === getBrazilDateDaysAgo(1);
        if (ehDeOntem && dentroDaMadrugada) {
          const { data: prevPlan } = await supabase
            .from("daily_goal_plans")
            .select("id, daily_goal, date")
            .eq("user_id", userId)
            .eq("date", activeSession.date)
            .maybeSingle();

          if (prevPlan) {
            planData = prevPlan;
            effectiveDate = activeSession.date;
            carriedSession = activeSession;
          }
        } else if (activeSession.date < today) {
          await fecharSessaoVelha(activeSession);
        }
      }
    }

    // Sem plano de hoje → cria na hora a partir do perfil (mesma regra do Hub).
    // Conta nova chega aqui direto do onboarding; não pode ver "Sem plano hoje".
    if (!planData && !carriedSession) {
      planData = await garantirPlanoDoDia(userId, today);
    }

    if (!planData) {
      setHasPlan(false);
      setLoading(false);
      return;
    }

    setHasPlan(true);
    setDailyGoal(planData.daily_goal);
    planIdRef.current = planData.id;
    planDateRef.current = effectiveDate;
    setSessionDate(effectiveDate);

    const { data: blocksData } = await supabase
      .from("hourly_goal_blocks")
      .select("id, hour_index, hour_label, target_amount, achieved_amount, is_completed, valor_dinheiro, valor_cartao, valor_pix, valor_calote, valor_gorjeta, timer_started_at, timer_status, timer_paused_at, lunch_ends_at")
      .eq("plan_id", planData.id)
      .order("hour_index");

    const loadedBlocks: DefconBlock[] = (blocksData || []).map((b: any) => ({
      id: b.id,
      hour_index: b.hour_index,
      hour_label: b.hour_label,
      target_amount: b.target_amount,
      achieved_amount: b.achieved_amount || 0,
      is_completed: b.is_completed,
      valor_dinheiro: b.valor_dinheiro || 0,
      valor_cartao: b.valor_cartao || 0,
      valor_pix: b.valor_pix || 0,
      valor_calote: b.valor_calote || 0,
      valor_gorjeta: b.valor_gorjeta || 0,
    }));

    // o que ainda está na fila do celular é mais novo que o servidor: soma por cima
    const fila = await lerFilaDoDia(planData.id, null);
    // + os lançamentos do livro-razão que ainda não subiram (sessão marcada pelo servidor)
    const blocosComFila = aplicarLivroNosBlocos(aplicarFilaNosBlocos(loadedBlocks, fila.blocos), await lancamentosPendentes({ plano: planData.id }));
    setBlocks(blocosComFila);
    const total = recalcTotal(blocosComFila);
    setTotalSold(total);

    // Check for active DEFCON session (reaproveita a sessão carregada na
    // segurança de meia-noite, se houver; senão busca a sessão da data efetiva)
    let session = carriedSession;
    if (!session) {
      const { data: todaySession } = await supabase
        .from("challenge_sessions")
        .select("*")
        .eq("user_id", userId)
        .eq("date", effectiveDate)
        .maybeSingle();
      session = todaySession;
    }

    if (session) {
      // o servidor decide se a sessão é do livro-razão (totais somados por ele)
      marcarSessaoLivro(session.id, !!(session as { totais_servidor?: boolean }).totais_servidor);
      // um registro recusado pelo servidor enquanto ninguém via a tela: avisa agora
      avisarRecusadosNaoVistos();
      setSessionId(session.id);
      sessionStartedAtRef.current = session.started_at ?? null;
      // Restaura o tempo ocioso acumulado (segundos em pausa) pra continuar somando.
      pausedSecondsRef.current = Number((session as { paused_seconds?: number }).paused_seconds) || 0;

      // Carrega as vendas-linha da sessão (aditivo — não afeta agregados).
      await loadSessionSales(session.id);

      // Load total approaches and current block approaches from challenge_blocks
      const { data: challengeBlocks } = await supabase
        .from("challenge_blocks")
        .select("approaches_count, block_index, sales_count")
        .eq("session_id", session.id);

      {
        // contadores que ainda estão na fila do celular vencem os do servidor
        const filaSessao = await lerFilaDoDia(null, session.id);
        const livroSessao = contadoresDoLivro(await lancamentosPendentes({ sessao: session.id }));
        const cbs = [...(challengeBlocks || [])].map((b) => {
          const f = filaSessao.contadores.get(b.block_index);
          return f ? { ...b, approaches_count: f.approaches_count, ...(f.sales_count != null ? { sales_count: f.sales_count } : {}) } : b;
        });
        for (const [idx, f] of filaSessao.contadores) {
          if (!cbs.some((b) => b.block_index === idx)) cbs.push({ block_index: idx, approaches_count: f.approaches_count, sales_count: f.sales_count ?? 0 } as never);
        }
        // livro-razão: o que ainda não subiu soma por cima do que o servidor contou
        for (const [idx, l] of livroSessao) {
          const i = cbs.findIndex((b) => b.block_index === idx);
          if (i < 0) cbs.push({ block_index: idx, approaches_count: Math.max(0, l.abordagens), sales_count: Math.max(0, l.vendas) } as never);
          else cbs[i] = { ...cbs[i]!, approaches_count: Math.max(0, (cbs[i]!.approaches_count || 0) + l.abordagens),
            sales_count: Math.max(0, Number((cbs[i] as { sales_count?: number }).sales_count || 0) + l.vendas) } as never;
        }
        const totalApp = cbs.reduce((sum, b) => sum + (b.approaches_count || 0), 0);
        setTotalApproaches(totalApp);

        // Restaura o número real de vendas SOMANDO sales_count de cada bloco.
        // (Antes lia sold_amount, coluna que nunca é gravada -> sempre 0, zerando as vendas.)
        const totalSls = cbs.reduce((sum, b) => sum + Number((b as any).sales_count || 0), 0);
        setTotalSalesCount(totalSls);

        // Restaura abordagens + vendas do bloco atual. IMPORTANTE: se o bloco atual
        // AINDA NÃO tem linha em challenge_blocks (ex.: bloco de extensão recém-criado
        // no "voltar +1h"), os contadores TÊM que zerar. Sem o else abaixo, ficavam com
        // o valor do bloco anterior e a 1ª venda gravava esse número inflado no bloco
        // novo — foi o bug do "voltou com 25 vendas e 50 abordagens".
        const currentChallengeBlock = cbs.find(b => b.block_index === session.current_block_index);
        if (currentChallengeBlock) {
          setBlockApproaches(currentChallengeBlock.approaches_count || 0);
          setBlockSalesCount(Number((currentChallengeBlock as any).sales_count || 0));
        } else {
          setBlockApproaches(0);
          setBlockSalesCount(0);
        }
      }

      if (session.status === "completed" || session.status === "abandoned") {
        // Tempo trabalhado reconstruído: blocos COMPLETOS + parcial do bloco atual (nunca a
        // hora cheia). O wall-clock (fim − início) inclui almoço/intervalos, então serve só de
        // teto de segurança. blockStart do bloco atual vem do timer_started_at daquele bloco.
        const idx = session.current_block_index || 0;
        setCurrentBlockIndex(idx);
        setSessionDistance(Number((session as { distance_meters?: number }).distance_meters) || 0);
        if (session.started_at && session.ended_at) {
          const curTimer = (blocksData?.[idx] as { timer_started_at?: string } | undefined)?.timer_started_at;
          const blockStart = curTimer ? new Date(curTimer) : null;
          setWorkedMinutes(calcWorkedMinutes(session.started_at, new Date(session.ended_at), idx, blockStart));
        } else {
          setWorkedMinutes(0);
        }
        setPhase(session.status === "completed" ? "finished" : "abandoned");
        setLoading(false);
        return;
      }

      // Active session - resume
      const blockIdx = session.current_block_index;
      setCurrentBlockIndex(blockIdx);

      const currentBlockData = blocksData?.[blockIdx];

      // BLOCO PAUSADO (almoço): recupera SEM bugar a hora. Se ainda está no almoço,
      // continua a pausa com o tempo restante; se o almoço já acabou (app fechado),
      // retoma o bloco EXATAMENTE no ponto em que pausou (nada de tempo perdido).
      const cbd = currentBlockData as { id?: string; timer_started_at?: string; timer_status?: string; timer_paused_at?: string; lunch_ends_at?: string } | undefined;
      if (cbd?.timer_status === "pausado" && cbd.timer_started_at && cbd.timer_paused_at) {
        const started = new Date(cbd.timer_started_at).getTime();
        const paused = new Date(cbd.timer_paused_at).getTime();
        const remainingAtPause = Math.max(0, Math.min(BLOCK_DURATION, Math.round(BLOCK_DURATION - (paused - started) / 1000)));
        setPausedBlockRemaining(remainingAtPause);
        const lunchEnds = cbd.lunch_ends_at ? new Date(cbd.lunch_ends_at).getTime() : 0;
        if (lunchEnds && Date.now() < lunchEnds) {
          const restanteSeg = Math.ceil((lunchEnds - Date.now()) / 1000);
          // Início/duração ORIGINAIS da pausa (não o "agora"), pra o tempo ocioso contar
          // também a parte que já passou enquanto o app esteve fechado.
          setLunchPauseStartedAt(new Date(paused));
          setLunchPauseDuration(Math.max(1, Math.round((lunchEnds - paused) / 1000)));
          setLunchPauseRemaining(restanteSeg);
          setLunchPauseUsed(true);
          // Recupera o motivo + a linha da pausa aberta (app recarregou no meio da pausa).
          try {
            const { data: pz } = await (supabase.from("defcon_pausas") as any)
              .select("id, motivo").eq("user_id", userId).is("fim", null)
              .order("inicio", { ascending: false }).limit(1).maybeSingle();
            if (pz?.id) { pausaIdRef.current = pz.id; setPausaMotivo((pz.motivo as MotivoPausa) || "almoco"); }
          } catch (e) { avisar.erro("DEFCON: ler pausa aberta", e); }
          setPhase("lunch_pause");
        } else {
          // Pausa terminou com o app fechado → contabiliza a duração cheia como ocioso.
          const idleSeg = lunchEnds ? Math.max(0, Math.round((lunchEnds - paused) / 1000)) : 0;
          if (idleSeg > 0) {
            // Fecha a pausa registrada que ficou aberta (voltou sozinho com o app fechado).
            try {
              const { error: pzErr } = await (supabase.from("defcon_pausas") as any)
                .update({ fim: new Date(lunchEnds).toISOString(), segundos: idleSeg })
                .eq("user_id", userId).is("fim", null);
              if (pzErr) avisar.erro("DEFCON: fechar pausa que ficou aberta", pzErr);
            } catch (e) { avisar.erro("DEFCON: fechar pausa que ficou aberta", e); }
            pausedSecondsRef.current += idleSeg;
            await supabase
              .from("challenge_sessions")
              .update({ paused_seconds: pausedSecondsRef.current } as never)
              .eq("id", session.id);
          }
          const newStartedAt = new Date(Date.now() - (BLOCK_DURATION - remainingAtPause) * 1000);
          await supabase
            .from("hourly_goal_blocks")
            .update({ timer_status: "running", timer_started_at: newStartedAt.toISOString(), timer_paused_at: null, lunch_ends_at: null } as never)
            .eq("id", cbd.id!);
          setBlockStartedAt(newStartedAt);
          setRemainingSeconds(remainingAtPause);
          setLunchPauseUsed(false);
          setPhase("running");
        }
        setLoading(false);
        return;
      }

      if (currentBlockData?.timer_started_at) {
        // RESTORE NÃO-DESTRUTIVO: hora que acabou com o app fechado mostra o relatório do MESMO bloco,
        // com os contadores persistidos. Nunca avança o bloco nem encerra a sessão sozinho (isso
        // apagava o bloco atual + contadores no reload); quem avança é o vendedor.
        voltarAoBloco(session.id, blockIdx, new Date(currentBlockData.timer_started_at));
      } else {
        const now = new Date();
        const currentBlock = loadedBlocks[blockIdx];
        if (currentBlock) {
          await supabase
            .from("hourly_goal_blocks")
            .update({ timer_status: "running", timer_started_at: now.toISOString() })
            .eq("id", currentBlock.id);
          setBlockStartedAt(now);
          setRemainingSeconds(BLOCK_DURATION);
          setPhase("running");
        }
      }
    } else {
      setPhase("idle");
    }

    setLoading(false);
  }, [userId, loadSessionSales, restaurarDoRetrato, voltarAoBloco]);

  /* A tela do DEFCON fica bloqueada em "CARREGANDO" enquanto `loading` for true.
     Se QUALQUER consulta aqui falhar (celular bloqueado, sinal caiu, prazo estourou),
     antes o `setLoading(false)` do fim nunca era alcançado e o vendedor ficava preso —
     só fechando o app na força. Agora a falha libera a tela do mesmo jeito e o app
     mostra o erro; quem chama decide se tenta de novo. (Rick, 13/09/2026.) */
  const loadData = useCallback(async () => {
    if (carregando.current) return;
    carregando.current = true;
    try {
      await loadDataInterno();
    } catch (e) {
      avisar.erro("DEFCON: não consegui carregar o dia", e);
      // caiu no meio da carga: tenta o retrato do celular antes de desistir
      if (!(await restaurarDoRetrato())) setLoading(false);
    } finally {
      carregando.current = false;
    }
  }, [loadDataInterno, restaurarDoRetrato]);

  /* RETRATO: a cada mudança do DEFCON, guarda no celular onde ele está — reabrir o app
     sem sinal volta exatamente aqui (somando o que ainda está na fila). */
  useEffect(() => {
    if (!userId || loading || !hasPlan || !planIdRef.current) return;
    salvarRetrato(userId, {
      salvo_em: new Date().toISOString(),
      data: planDateRef.current,
      planId: planIdRef.current,
      dailyGoal,
      sessionId,
      sessionStartedAt: sessionStartedAtRef.current,
      fase: phase,
      blocos: blocks,
      blocoAtual: currentBlockIndex,
      blocoIniciouEm: blockStartedAt ? blockStartedAt.toISOString() : null,
      pausaIniciouEm: lunchPauseStartedAt ? lunchPauseStartedAt.toISOString() : null,
      pausaDuracao: lunchPauseDuration,
      blocoRestanteNaPausa: pausedBlockRemaining,
      abordagensBloco: blockApproaches,
      vendasBloco: blockSalesCount,
      abordagensTotal: totalApproaches,
      vendasTotal: totalSalesCount,
    });
  }, [userId, loading, hasPlan, dailyGoal, sessionId, phase, blocks, currentBlockIndex, blockStartedAt,
      lunchPauseStartedAt, lunchPauseDuration, pausedBlockRemaining, blockApproaches, blockSalesCount, totalApproaches, totalSalesCount]);

  /* TARJA "esperando sinal": o carteiro avisa quanto falta; quando algo sobe, a lista
     de vendas recarrega do servidor (já com as que estavam na fila). */
  useEffect(() => {
    if (!userId) return;
    const aoMudar = (e: Event) => {
      const d = (e as CustomEvent<{ pendentes: number; enviou: number }>).detail;
      setPendentes(d?.pendentes ?? 0);
      if ((d?.enviou ?? 0) > 0 && sessionIdRef.current) void loadSessionSales(sessionIdRef.current);
    };
    window.addEventListener("orbis:fila", aoMudar);
    void contarPendentes().then(setPendentes);
    enviarFila(); // abriu o DEFCON: manda o que tiver ficado pra trás
    return () => window.removeEventListener("orbis:fila", aoMudar);
  }, [userId, loadSessionSales]);

  /* LIVRO-RAZÃO: os totais são do servidor, e o widget / a tela bloqueada podem ter vendido
     enquanto o app estava fechado. Ao voltar pro app, relê bloco, contadores e vendas em
     silêncio (sem tela de carregamento). Só aplica se não há lançamento esperando na fila
     antes NEM depois da leitura: assim nunca mostra uma venda a menos nem duas vezes. */
  const atualizarDoServidor = useCallback(async () => {
    const sid = sessionIdRef.current, pid = planIdRef.current;
    if (!sid || !pid || !usaLivro(sid)) return;
    if ((await lancamentosPendentes({ sessao: sid })).length) return;
    const [{ data: hb, error: e1 }, { data: cb, error: e2 }] = await Promise.all([
      supabase.from("hourly_goal_blocks").select("id, achieved_amount, valor_dinheiro, valor_cartao, valor_pix, valor_calote, valor_gorjeta").eq("plan_id", pid),
      supabase.from("challenge_blocks").select("block_index, approaches_count, sales_count").eq("session_id", sid),
    ]);
    if (e1 || e2 || !hb || !cb) return;
    if ((await lancamentosPendentes({ sessao: sid })).length || sessionIdRef.current !== sid) return;
    const porId = new Map((hb as { id: string }[]).map((b) => [b.id, b as Record<string, number> & { id: string }]));
    const novos = blocksRef.current.map((b) => {
      const v = porId.get(b.id);
      return v ? { ...b, achieved_amount: Number(v.achieved_amount) || 0, valor_dinheiro: Number(v.valor_dinheiro) || 0, valor_cartao: Number(v.valor_cartao) || 0,
        valor_pix: Number(v.valor_pix) || 0, valor_calote: Number(v.valor_calote) || 0, valor_gorjeta: Number(v.valor_gorjeta) || 0 } : b;
    });
    setBlocks(novos);
    setTotalSold(recalcTotal(novos));
    const cont = cb as { block_index: number; approaches_count: number | null; sales_count: number | null }[];
    setTotalApproaches(cont.reduce((s, b) => s + (b.approaches_count || 0), 0));
    setTotalSalesCount(cont.reduce((s, b) => s + (b.sales_count || 0), 0));
    const atual = cont.find((b) => b.block_index === currentBlockIndexRef.current);
    setBlockApproaches(atual?.approaches_count || 0);
    setBlockSalesCount(atual?.sales_count || 0);
    await loadSessionSales(sid);
  }, [loadSessionSales]);

  /* VOLTOU PRO APP: se a carga anterior ficou pendurada (aba congelada), refaz.
     É o caso do vendedor que bloqueia o telefone ou sai pra responder uma mensagem. */
  useEffect(() => {
    if (!userId) return;
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      if (carregando.current) return;
      if (loadingRef.current) void loadData();
      else void atualizarDoServidor();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
    };
  }, [userId, loadData, atualizarDoServidor]);

  /* PULSO DO FOCO (BUG-008, 18/10): o robô do banco (pluggy-hora) só lê o banco
     de hora em hora enquanto a sessão foi tocada nos últimos 30 min — e ela só era
     tocada quando entrava VENDA. Meia hora sem vender (almoço, movimento fraco) e o
     robô achava que o Foco tinha morrido: a tela ficava horas com a leitura velha.
     Agora, com a tela do Foco aberta, a sessão recebe um toque a cada 10 min
     (sem gastar leitura do banco: é só um update que roda o gatilho de updated_at). */
  useEffect(() => {
    if (!userId || !sessionId) return;
    if (!["running", "break", "block_report", "lunch_pause"].includes(phase)) return;
    const toque = () => {
      if (document.visibilityState !== "visible") return;
      void supabase.from("challenge_sessions").update({ updated_at: new Date().toISOString() } as never).eq("id", sessionId)
        .then(({ error }) => { if (error) avisar.silencioso("DEFCON: pulso da sessão", error); });
    };
    toque();
    const t = setInterval(toque, 10 * 60_000);
    document.addEventListener("visibilitychange", toque);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", toque); };
  }, [userId, sessionId, phase]);

  // Pausa (almoço/descanso) — DISPONÍVEL QUANTAS VEZES precisar durante o corre.
  const startLunchPause = async (durationMinutes: number, motivo: MotivoPausa = "almoco") => {
    if (!userId || phase !== "running") return;

    // Trava a duração: um dedo errado (ex.: 180 em vez de 18) prendia o vendedor
    // 3 horas na tela de almoço. Banheiro/conversar são "até eu voltar" com teto de segurança.
    const teto = TETO_PAUSA_MIN[motivo] ?? 120;
    const mins = motivo === "almoco"
      ? Math.max(1, Math.min(teto, Math.floor(durationMinutes) || 0))
      : teto;
    if (mins <= 0) return;

    const now = new Date();
    const currentRemaining = remainingSeconds;

    setPausedBlockRemaining(currentRemaining);
    setLunchPauseDuration(mins * 60);
    setLunchPauseStartedAt(now);
    setLunchPauseRemaining(mins * 60);
    setLunchPauseUsed(true);
    setPausaMotivo(motivo);

    // Registro da pausa com motivo — o relatório mostra a folga exata (🚻 2x 6min, 🍽️ 40min...).
    pausaIdRef.current = null;
    try {
      const { data: pz, error: pzErr } = await (supabase.from("defcon_pausas") as any)
        .insert({ user_id: userId, session_id: sessionIdRef.current, motivo, inicio: now.toISOString() })
        .select("id")
        .maybeSingle();
      if (pzErr) avisar.erro("DEFCON: registrar pausa", pzErr);
      pausaIdRef.current = (pz as { id?: string } | null)?.id ?? null;
    } catch (e) { avisar.erro("DEFCON: registrar pausa", e); }

    const currentBlockData = blocks[currentBlockIndex];
    if (currentBlockData) {
      // lunch_ends_at PERSISTE a pausa: se o app recarregar no meio do almoço, a gente
      // restaura a pausa (ou retoma o bloco no ponto exato) — sem "bugar" a hora.
      await gravar("hourly_goal_blocks", currentBlockData.id, {
        timer_status: "pausado", timer_paused_at: now.toISOString(), lunch_ends_at: new Date(now.getTime() + mins * 60000).toISOString(),
      });
    }

    clearTimer();
    setPhase("lunch_pause");
  };

  const resumeFromLunch = useCallback(async () => {
    const now = new Date();
    // Contabiliza o tempo REAL que ficou pausado (do início da pausa até agora, sem passar
    // da duração escolhida) — vira o "tempo ocioso" do relatório.
    const inicio = lunchPauseStartedAtRef.current;
    if (inicio) {
      const durSeg = lunchPauseDurationRef.current || 0;
      const decorrido = Math.round((now.getTime() - inicio.getTime()) / 1000);
      const seg = Math.min(durSeg || decorrido, decorrido);
      await acumularPausa(seg);
      const pid = pausaIdRef.current;
      pausaIdRef.current = null;
      if (pid) {
        try {
          const { error: pzErr } = await (supabase.from("defcon_pausas") as any)
            .update({ fim: new Date(inicio.getTime() + seg * 1000).toISOString(), segundos: Math.max(0, Math.round(seg)) })
            .eq("id", pid);
          if (pzErr) avisar.erro("DEFCON: fechar pausa", pzErr);
        } catch (e) { avisar.erro("DEFCON: fechar pausa", e); }
      }
    }
    const currentBlockData = blocksRef.current[currentBlockIndexRef.current];

    if (currentBlockData) {
      const newStartedAt = new Date(now.getTime() - (BLOCK_DURATION - pausedBlockRemaining) * 1000);
      await gravar("hourly_goal_blocks", currentBlockData.id, {
        timer_status: "running", timer_started_at: newStartedAt.toISOString(), timer_paused_at: null, lunch_ends_at: null,
      });

      setBlockStartedAt(newStartedAt);
      setRemainingSeconds(pausedBlockRemaining);
    }

    setLunchPauseUsed(false);
    setPhase("running");
  }, [pausedBlockRemaining, clearTimer]);

  const skipBreak = useCallback(() => {
    clearTimer();
    advanceToNextBlock();
  }, [clearTimer, advanceToNextBlock]);

  const skipLunchPause = useCallback(() => {
    clearTimer();
    resumeFromLunch();
  }, [clearTimer, resumeFromLunch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Timer countdown
  useEffect(() => {
    clearTimer();

    if (phase === "running" && blockStartedAt) {
      // O contador VISUAL (segundo a segundo) vive no <BlockCountdown/> dentro da tela,
      // com tick próprio. Aqui o estado só atualiza em passos de ~15s — atualizar todo
      // segundo re-renderizava a página INTEIRA do DEFCON 60x/min (bateria + engasgos).
      let lastCoarse = -1;
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - blockStartedAt.getTime()) / 1000);
        const remaining = Math.max(0, BLOCK_DURATION - elapsed);
        const coarse = remaining <= 0 ? 0 : Math.ceil(remaining / 15);
        if (coarse !== lastCoarse) {
          lastCoarse = coarse;
          setRemainingSeconds(remaining);
        }

        if (remaining <= 0) {
          clearTimer();
          handleBlockTimeUp();
        }
      }, 1000);
    } else if (phase === "break" && breakStartedAt) {
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - breakStartedAt.getTime()) / 1000);
        const remaining = Math.max(0, BREAK_DURATION - elapsed);
        setBreakRemaining(remaining);

        if (remaining <= 0) {
          clearTimer();
          advanceToNextBlock();
        }
      }, 1000);
    } else if (phase === "lunch_pause" && lunchPauseStartedAt && lunchPauseDuration > 0) {
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - lunchPauseStartedAt.getTime()) / 1000);
        const remaining = Math.max(0, lunchPauseDuration - elapsed);
        setLunchPauseRemaining(remaining);

        if (remaining <= 0) {
          clearTimer();
          resumeFromLunch();
        }
      }, 1000);
    } else if (phase === "lunch_pause") {
      // Estado inconsistente: está em "almoço" mas sem início/duração (ex.: o app
      // recarregou no meio da pausa). Antes ficava travado pra sempre nessa tela,
      // sem contador. Agora volta pro desafio na hora.
      clearTimer();
      resumeFromLunch();
    }

    return clearTimer;
  }, [phase, blockStartedAt, breakStartedAt, lunchPauseStartedAt, lunchPauseDuration, clearTimer, handleBlockTimeUp, advanceToNextBlock]);

  const startChallenge = async () => {
    if (!userId || blocks.length === 0) return;
    // Começar o dia cria a sessão no servidor. Sem sinal, o caminho é o DEFCON offline.
    if (!(await temSinal())) {
      avisar.usuario("Sem sinal pra começar o dia aqui. Toque em \"DEFCON offline\" que tudo fica salvo no celular.", null, "DEFCON: começar sem sinal");
      setOfflineSemDia(true);
      return;
    }

    pausedSecondsRef.current = 0; // novo dia/sessão: zera o tempo ocioso acumulado
    const today = getBrazilDate();
    const startTime = new Date();

    const { data: existingSession } = await supabase
      .from("challenge_sessions")
      .select("*")   // "*" (not the new column by name): works before and after the ledger migration
      .eq("user_id", userId)
      .eq("date", today)
      .maybeSingle();

    let sid: string;
    if (existingSession) {
      await supabase
        .from("challenge_sessions")
        .update({
          status: "active",
          daily_goal: dailyGoal,
          total_blocks: blocks.length,
          current_block_index: 0,
          total_sold: totalSold,
          started_at: startTime.toISOString(),
          ended_at: null,
        })
        .eq("id", existingSession.id);
      sid = existingSession.id;
      marcarSessaoLivro(sid, !!(existingSession as { totais_servidor?: boolean }).totais_servidor);
    } else {
      const { data: newSession } = await supabase
        .from("challenge_sessions")
        .insert({
          user_id: userId,
          date: today,
          daily_goal: dailyGoal,
          status: "active",
          total_blocks: blocks.length,
          current_block_index: 0,
          total_sold: totalSold,
        })
        .select("*")
        .single();
      if (!newSession) return;
      sid = newSession.id;
      // o servidor marca (ou não) a sessão nova; daqui em diante as vendas seguem o que ele disse
      marcarSessaoLivro(sid, !!(newSession as { totais_servidor?: boolean }).totais_servidor);
    }

    setSessionId(sid);
    sessionStartedAtRef.current = startTime.toISOString();

    const { data: workSession } = await supabase
      .from("work_sessions")
      .select("id, status")
      .eq("user_id", userId)
      .eq("planning_date", today)
      .maybeSingle();

    if (!workSession) {
      await supabase.from("work_sessions").insert({
        user_id: userId,
        planning_date: today,
        start_timestamp: startTime.toISOString(),
        meta_dia: dailyGoal,
        ritmo_ideal_inicial: dailyGoal / blocks.length,
        status: "active",
      });
    } else if (workSession.status !== "active" && workSession.status !== "finished") {
      await supabase
        .from("work_sessions")
        .update({ status: "active", start_timestamp: startTime.toISOString() })
        .eq("id", workSession.id);
    }

    const firstBlock = blocks[0];
    if (!firstBlock) return;
    await supabase
      .from("hourly_goal_blocks")
      .update({ timer_status: "running", timer_started_at: startTime.toISOString() })
      .eq("id", firstBlock.id);

    // Reset block counters (totals are loaded from DB or start at 0 for new sessions)
    setBlockApproaches(0);
    setBlockSalesCount(0);
    if (!existingSession) {
      setTotalApproaches(0);
      setTotalSalesCount(0);
    }

    setCurrentBlockIndex(0);
    setBlockStartedAt(startTime);
    setRemainingSeconds(BLOCK_DURATION);
    setWorkedMinutes(null);
    setPhase("running");

    celebrationSounds.playDefconActivation();
  };

  /** produto: o que saiu do estoque nessa venda (combo "3 por R$ 10" = qty 3).
   *  O gatilho defcon_venda_estoque baixa estoque, carga, receita, custo e
   *  histórico no banco — e desfaz tudo se a venda for apagada. */
  const addSale = async (
    amount: number,
    method: "dinheiro" | "pix" | "cartao" = "dinheiro",
    produto?: { id: string; qty: number } | null,
    /** VANT Quick only: the widget tap's id becomes the sale's id (same sale if delivered twice) */
    idVenda?: string,
  ) => {
    if (!userId || phase !== "running" || amount <= 0) return;

    const currentBlock = blocks[currentBlockIndex];
    if (!currentBlock) return;
    prepararSom(); // still inside the tap: the sound itself plays only after the sale is saved

    const newDinheiro = round2(currentBlock.valor_dinheiro + (method === "dinheiro" ? amount : 0));
    const newPix = round2(currentBlock.valor_pix + (method === "pix" ? amount : 0));
    const newCartao = round2(currentBlock.valor_cartao + (method === "cartao" ? amount : 0));
    const newAchieved = round2(newDinheiro + newCartao + newPix + currentBlock.valor_calote);
    const newTotal = round2(totalSold + amount);
    const newBlockSales = blockSalesCount + 1;
    const newApproaches = blockApproaches + 1; // quem comprou foi abordado

    // OTIMISTA: atualiza a TELA na hora (sem esperar a rede). É isso que deixa o
    // toque instantâneo — a gravação no banco acontece logo em seguida, em background.
    setBlocks(prev =>
      prev.map((b, i) =>
        i === currentBlockIndex
          ? { ...b, achieved_amount: newAchieved, valor_dinheiro: newDinheiro, valor_pix: newPix, valor_cartao: newCartao }
          : b
      )
    );
    setTotalSold(newTotal);
    setBlockSalesCount(newBlockSales);
    setTotalSalesCount(prev => prev + 1);
    setBlockApproaches(newApproaches);
    setTotalApproaches(prev => prev + 1);

    // Persiste no banco. IMPORTANTE: o supabase-js NAO lanca excecao quando esta
    // offline — ele RETORNA { error }. Por isso a gente (1) checa navigator.onLine pra
    // enfileirar direto sem nem tentar a rede e (2) checa o error retornado como
    // fallback. Enfileira o estado ABSOLUTO do bloco (idempotente no upsert por id).
    const blockState = {
      ...currentBlock,
      achieved_amount: newAchieved,
      valor_dinheiro: newDinheiro,
      valor_pix: newPix,
      valor_cartao: newCartao,
    };
    // A venda nasce aqui, com id próprio: online ou na fila, é sempre a MESMA venda.
    const linha = sessionId
      ? novaLinhaVenda({
          user_id: userId, session_id: sessionId, block_index: currentBlockIndex, amount, method, late: false,
          ...(produto ? { product_id: produto.id, qty: Math.max(1, produto.qty) } : {}),
        }, idVenda)
      : null;
    // CELULAR PRIMEIRO (19/10): a venda é guardada no aparelho ANTES de qualquer rede.
    // O carteiro leva pro servidor em ordem; sinal fraco ou app fechado não perdem nada.
    if (linha) setSessionSales((prev) => [...prev, linha]);
    // Sessão do livro-razão (servidor soma): um lançamento com o id da venda, nada absoluto.
    if (linha && usaLivro(sessionId)) {
      await guardarLancamento({
        id: linha.id, tipo: "venda", sessao: linha.session_id, plano: planIdRef.current, bloco: currentBlockIndex,
        valor: amount, metodo: method, produto: produto?.id ?? null, qtd: produto ? Math.max(1, produto.qty) : null, criadoEm: linha.created_at,
      });
      vendaSalva(linha.id); // kept in the phone's persistent queue: now it is a sale
      enviarFila();
      return;
    }
    await queueBlockOffline(blockState, userId, planIdRef.current, planDateRef.current);
    if (await queueVendaOffline(linha, newTotal)) vendaSalva(linha?.id);
    if (sessionId) await saveBlockApproaches(sessionId, currentBlockIndex, newApproaches, newBlockSales);
    enviarFila();
  };

  // Exclui UMA venda-linha (defcon_sales) e REVERTE seu efeito nos agregados do
  // bloco dela — espelhando addSale ao contrário. Dinheiro sempre é estornado;
  // sales_count só decrementa se NÃO for pix-depois (que nunca somou conversão).
  const deleteSale = async (sale: any) => {
    if (!userId || !sale?.id) return;
    // Anti toque-duplo: excluir a mesma venda 2x estornava o valor em dobro.
    if (deletingSalesRef.current.has(sale.id)) return;
    deletingSalesRef.current.add(sale.id);

    const amount = Number(sale.amount) || 0;
    const isTip = sale.method === "gorjeta";
    const method: "dinheiro" | "pix" | "cartao" =
      sale.method === "pix" || sale.method === "cartao" ? sale.method : "dinheiro";
    const blockIdx = Number(sale.block_index) || 0;
    const isLate = !!sale.late;

    // OTIMISTA: a TELA muda na hora (some da lista, estorna valores/contadores) e a
    // gravação acontece em seguida. Antes eram até 6 requisições EM FILA antes de
    // qualquer mudança visível — o usuário achava que o toque não tinha pego.
    const targetBlock = blocks[blockIdx];
    const newDinheiro = targetBlock ? round2(Math.max(0, targetBlock.valor_dinheiro - (method === "dinheiro" ? amount : 0))) : 0;
    const newPix = targetBlock ? round2(Math.max(0, targetBlock.valor_pix - (method === "pix" ? amount : 0))) : 0;
    const newCartao = targetBlock ? round2(Math.max(0, targetBlock.valor_cartao - (method === "cartao" ? amount : 0))) : 0;
    const newGorjeta = targetBlock ? round2(Math.max(0, (targetBlock.valor_gorjeta || 0) - (isTip ? amount : 0))) : 0;
    const newAchieved = targetBlock ? round2(Math.max(0, newDinheiro + newCartao + newPix + targetBlock.valor_calote)) : 0;
    const newTotal = round2(Math.max(0, totalSold - amount));

    setSessionSales(prev => prev.filter((s) => s?.id !== sale.id));
    if (targetBlock) {
      setBlocks(prev =>
        prev.map((b, i) =>
          i === blockIdx
            ? { ...b, achieved_amount: newAchieved, valor_dinheiro: newDinheiro, valor_pix: newPix, valor_cartao: newCartao, valor_gorjeta: newGorjeta }
            : b
        )
      );
    }
    setTotalSold(newTotal);

    // Sessão do livro-razão: apagar é UM lançamento (o servidor desconta dinheiro, venda e
    // abordagem). Se a venda ainda nem subiu, ela só sai da fila. A tela muda igual a antes.
    if (sessionId && usaLivro(sessionId)) {
      await apagarVendaDoLivro({
        id: String(sale.id), tipoVenda: isTip ? "gorjeta" : isLate ? "venda_tardia" : "venda", sessao: sessionId, plano: planIdRef.current,
        bloco: blockIdx, valor: amount, metodo: isTip ? "gorjeta" : method, tardia: isLate, criadoEm: new Date().toISOString(),
      });
      if (!isLate && !isTip) {
        setTotalSalesCount(prev => Math.max(0, prev - 1));
        setTotalApproaches(prev => Math.max(0, prev - 1));
        if (blockIdx === currentBlockIndex) {
          setBlockSalesCount(prev => Math.max(0, prev - 1));
          setBlockApproaches(prev => Math.max(0, prev - 1));
        }
      }
      enviarFila();
      deletingSalesRef.current.delete(sale.id);
      return;
    }
    // CELULAR PRIMEIRO (19/10): apagar também vai pra fila. Se a venda ainda nem
    // tinha subido, ela só sai da fila e nunca chega no servidor.
    await apagarVendaOffline(sale.id);
    if (targetBlock) {
      await queueBlockOffline(
        { ...targetBlock, achieved_amount: newAchieved, valor_dinheiro: newDinheiro, valor_pix: newPix, valor_cartao: newCartao, valor_gorjeta: newGorjeta },
        userId, planIdRef.current, planDateRef.current,
      );
    }
    if (sessionId) await guardarTotalSessaoOffline(sessionId, newTotal);

    // venda E abordagem: tocar em "venda" soma 1 abordagem automaticamente,
    // então ao excluir a venda a gente tira a venda E a abordagem.
    // (pix-depois e gorjeta nunca somaram venda nem abordagem, então não mexe.)
    if (!isLate && !isTip && sessionId) {
      let base: { approaches_count: number; sales_count: number } | null = null;
      if (blockIdx === currentBlockIndex) {
        base = { approaches_count: blockApproaches, sales_count: blockSalesCount };
      } else {
        const { data: cb, error: cbErr } = await supabase
          .from("challenge_blocks").select("approaches_count, sales_count")
          .eq("session_id", sessionId).eq("block_index", blockIdx).maybeSingle();
        if (!cbErr) base = { approaches_count: Number((cb as any)?.approaches_count || 0), sales_count: Number((cb as any)?.sales_count || 0) };
      }
      if (base) await saveBlockApproaches(sessionId, blockIdx, Math.max(0, base.approaches_count - 1), Math.max(0, base.sales_count - 1));

      setTotalSalesCount(prev => Math.max(0, prev - 1));
      setTotalApproaches(prev => Math.max(0, prev - 1));
      if (blockIdx === currentBlockIndex) {
        setBlockSalesCount(prev => Math.max(0, prev - 1));
        setBlockApproaches(prev => Math.max(0, prev - 1));
      }
    }

    enviarFila();
    deletingSalesRef.current.delete(sale.id);
  };

  // "Pix que caiu depois": pagamento atrasado de uma venda já registrada.
  // Soma SÓ dinheiro (valor_pix + achieved_amount + total_sold) — NÃO mexe em
  // sales_count nem abordagens, porque não é uma nova conversão.
  const addLatePix = async (amount: number) => {
    if (!userId || amount <= 0) return;

    const blockIdx = currentBlockIndex;
    const currentBlock = blocks[blockIdx];
    if (!currentBlock) return;
    prepararSom();

    const newPix = round2(currentBlock.valor_pix + amount);
    const newAchieved = round2(currentBlock.valor_dinheiro + currentBlock.valor_cartao + newPix + currentBlock.valor_calote);
    const newTotal = round2(totalSold + amount);

    // OTIMISTA: tela na hora; banco em seguida.
    setBlocks(prev =>
      prev.map((b, i) =>
        i === blockIdx ? { ...b, achieved_amount: newAchieved, valor_pix: newPix } : b
      )
    );
    setTotalSold(newTotal);

    const blockState = { ...currentBlock, achieved_amount: newAchieved, valor_pix: newPix };
    const linha = sessionId
      ? novaLinhaVenda({ user_id: userId, session_id: sessionId, block_index: blockIdx, amount, method: "pix", late: true })
      : null;
    // celular primeiro, carteiro depois (ver addSale)
    if (linha) setSessionSales((prev) => [...prev, linha]);
    if (linha && usaLivro(sessionId)) {
      await guardarLancamento({ id: linha.id, tipo: "venda_tardia", sessao: linha.session_id, plano: planIdRef.current, bloco: blockIdx, valor: amount, metodo: "pix", criadoEm: linha.created_at });
      vendaSalva(linha.id);
      enviarFila();
      return;
    }
    await queueBlockOffline(blockState, userId, planIdRef.current, planDateRef.current);
    if (await queueVendaOffline(linha, newTotal)) vendaSalva(linha?.id);
    enviarFila();
  };

  const addTip = async (amount: number) => {
    if (!userId || phase !== "running" || amount <= 0) return;
    const currentBlock = blocks[currentBlockIndex];
    if (!currentBlock) return;

    const newDinheiro = round2(currentBlock.valor_dinheiro + amount);
    const newGorjeta = round2((currentBlock.valor_gorjeta || 0) + amount);
    const newAchieved = round2(newDinheiro + currentBlock.valor_cartao + currentBlock.valor_pix + currentBlock.valor_calote);
    const newTotal = round2(totalSold + amount);

    // OTIMISTA: tela na hora; banco em seguida.
    setBlocks(prev =>
      prev.map((b, i) =>
        i === currentBlockIndex
          ? { ...b, achieved_amount: newAchieved, valor_dinheiro: newDinheiro, valor_gorjeta: newGorjeta }
          : b
      )
    );
    setTotalSold(newTotal);

    const blockState = { ...currentBlock, achieved_amount: newAchieved, valor_dinheiro: newDinheiro, valor_gorjeta: newGorjeta };
    const linha = sessionId
      ? novaLinhaVenda({ user_id: userId, session_id: sessionId, block_index: currentBlockIndex, amount, method: "gorjeta", late: false })
      : null;
    // celular primeiro, carteiro depois (ver addSale). A gorjeta vira LINHA em
    // defcon_sales (method='gorjeta') pra aparecer no histórico e poder ser cancelada.
    if (linha) setSessionSales((prev) => [...prev, linha]);
    if (linha && usaLivro(sessionId)) {
      await guardarLancamento({ id: linha.id, tipo: "gorjeta", sessao: linha.session_id, plano: planIdRef.current, bloco: currentBlockIndex, valor: amount, metodo: "gorjeta", criadoEm: linha.created_at });
      enviarFila();
      return;
    }
    await queueBlockOffline(blockState, userId, planIdRef.current, planDateRef.current);
    await queueVendaOffline(linha, newTotal);
    enviarFila();
  };

  const addApproach = async () => {
    if (phase !== "running") return;
    const newApproaches = blockApproaches + 1;
    setBlockApproaches(newApproaches);
    setTotalApproaches(prev => prev + 1);

    // Sessão do livro-razão: UMA abordagem com id próprio (o servidor conta; nunca um total).
    if (sessionId && usaLivro(sessionId)) {
      await guardarLancamento({ id: novaLinhaVenda({ user_id: userId ?? "", session_id: sessionId, block_index: currentBlockIndex, amount: 0, method: "dinheiro", late: false }).id,
        tipo: "abordagem", sessao: sessionId, plano: planIdRef.current, bloco: currentBlockIndex, criadoEm: new Date().toISOString() });
      enviarFila();
      return;
    }
    // Persist to DB immediately (passa também as vendas do bloco pra manter o upsert consistente).
    // AWAIT obrigatório: garante que a abordagem fique gravada antes de retornar,
    // pra não perder a última contagem se o app for morto logo após o toque.
    if (sessionId) {
      await saveBlockApproaches(sessionId, currentBlockIndex, newApproaches, blockSalesCount);
    }
  };

  const addOccurrence = async (description: string) => {
    if (!userId || !sessionId) return;
    const { error } = await supabase.from("defcon_occurrences").insert({
      user_id: userId,
      session_id: sessionId,
      block_index: currentBlockIndex,
      description,
    });
    if (error) avisar.usuario("Não consegui salvar a ocorrência. Tenta de novo.", error, "DEFCON: salvar ocorrência");
  };

  const endChallenge = async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    clearTimer();

    // Save current block approaches (and close the block)
    await saveBlockApproaches(sid, currentBlockIndexRef.current, blockApproachesRef.current, undefined, true);
    // Totals already accumulated in real-time — no need to add again

    const endedAt = new Date();
    // Encerramento manual — blocos completos + parcial do bloco atual (sem cravar hora cheia).
    // Vai pela fila: sem sinal, o dia fecha no celular e sobe quando o sinal voltar.
    const inicio = sessionStartedAtRef.current;
    const worked = inicio ? calcWorkedMinutes(inicio, endedAt, currentBlockIndexRef.current, blockStartedAtRef.current) : null;
    if (worked != null) setWorkedMinutes(worked);
    await gravar("challenge_sessions", sid, {
      status: "abandoned", ended_at: endedAt.toISOString(), ...(worked != null ? { worked_minutes: worked } : {}),
    }); // sem total_sold: ver completeChallenge (03/10)

    /* Dashboard v9.1 "padrão Opal" (Rick, 01/09): a chama de dias trabalhados
       acende quando ele FECHA o DEFCON e a Home abre. Marcamos aqui; a Home lê
       uma vez, roda a animação e apaga a chave — assim ninguém assiste de novo
       dando refresh, e a chama nunca mente. Só marca se houve venda: dia sem
       venda não é dia trabalhado. */
    // 05/11: the day counts from the moment the Foco opened; the end-of-day screen plays on the Home
    marcarFimDoDia(userId);

    setPhase("abandoned");
  };

  const savePaymentBreakdown = async (dinheiro: number, cartao: number, pix: number) => {
    if (!userId) return;
    const total = totalSoldRef.current;
    const calote = Math.max(0, total - (dinheiro + cartao + pix));

    const blks = blocksRef.current;
    const totalFromBlocks = blks.reduce((sum, b) => sum + b.valor_dinheiro + b.valor_cartao + b.valor_pix + b.valor_calote, 0);

    // Sessão do livro-razão: a mesma divisão, mas cada bloco vai pro servidor como UMA
    // redistribuição explícita (mesmo total do bloco, centavo por centavo).
    if (usaLivro(sessionIdRef.current)) {
      const novos = new Map<string, { valor_dinheiro: number; valor_cartao: number; valor_pix: number; valor_calote: number; achieved_amount: number }>();
      for (const block of blks) {
        const blockTotal = round2(block.valor_dinheiro + block.valor_cartao + block.valor_pix + block.valor_calote);
        if (blockTotal <= 0 || totalFromBlocks <= 0) continue;
        const ratio = blockTotal / totalFromBlocks;
        const d = round2(dinheiro * ratio), c = round2(cartao * ratio), p = round2(pix * ratio);
        let cal = round2(calote * ratio), dd = d;
        const resto = round2(blockTotal - (d + c + p + cal));        // o centavo do arredondamento
        if (cal + resto >= 0) cal = round2(cal + resto); else dd = round2(d + resto);
        try {
          await redistribuirBloco(block.id, { dinheiro: dd, cartao: c, pix: p, calote: cal });
        } catch (e) {
          avisar.usuario(e instanceof Error && e.message === "valores_mudaram"
            ? "Entrou venda nova enquanto você ajustava. Confira os valores e salve de novo."
            : "Não consegui salvar a divisão. Tenta de novo.", e, "DEFCON: dividir recebimentos (livro)");
          void loadData();
          return;
        }
        novos.set(block.id, { valor_dinheiro: dd, valor_cartao: c, valor_pix: p, valor_calote: cal, achieved_amount: blockTotal });
      }
      setBlocks(prev => prev.map(b => { const n = novos.get(b.id); return n ? { ...b, ...n } : b; }));
      await syncBlocksToDailySales(userId, planDateRef.current);
      return;
    }

    for (const block of blks) {
      const blockTotal = block.valor_dinheiro + block.valor_cartao + block.valor_pix + block.valor_calote;
      if (blockTotal <= 0 || totalFromBlocks <= 0) continue;

      const ratio = blockTotal / totalFromBlocks;
      const bDinheiro = Math.round(dinheiro * ratio * 100) / 100;
      const bCartao = Math.round(cartao * ratio * 100) / 100;
      const bPix = Math.round(pix * ratio * 100) / 100;
      const bCalote = Math.round(calote * ratio * 100) / 100;

      const { error: blkErr } = await supabase
        .from("hourly_goal_blocks")
        .update({
          valor_dinheiro: bDinheiro,
          valor_cartao: bCartao,
          valor_pix: bPix,
          valor_calote: bCalote,
          achieved_amount: bDinheiro + bCartao + bPix + bCalote,
        })
        .eq("id", block.id);
      if (blkErr) throw blkErr;
    }

    setBlocks(prev =>
      prev.map(b => {
        const blockTotal = b.valor_dinheiro + b.valor_cartao + b.valor_pix + b.valor_calote;
        if (blockTotal <= 0 || totalFromBlocks <= 0) return b;
        const ratio = blockTotal / totalFromBlocks;
        const bDinheiro = Math.round(dinheiro * ratio * 100) / 100;
        const bCartao = Math.round(cartao * ratio * 100) / 100;
        const bPix = Math.round(pix * ratio * 100) / 100;
        const bCalote = Math.round(calote * ratio * 100) / 100;
        return {
          ...b,
          valor_dinheiro: bDinheiro,
          valor_cartao: bCartao,
          valor_pix: bPix,
          valor_calote: bCalote,
          achieved_amount: bDinheiro + bCartao + bPix + bCalote,
        };
      })
    );

    await syncBlocksToDailySales(userId, planDateRef.current);
  };

  // "Voltar e vender mais" depois de finalizar o dia. Retoma no ponto EXATO em que parou:
  // se você fechou o dia na 2ª hora aos 38min, volta na 2ª hora com 22min restantes — NÃO
  // pula pra frente (o bug antigo criava sempre um bloco novo no fim → 7ª hora). Só cria um
  // bloco extra de bônus quando TODOS os blocos do plano já foram usados por completo.
  const extendChallenge = async () => {
    const sid = sessionIdRef.current;
    const pid = planIdRef.current;
    if (!sid || !pid || !userId) return;

    // Lê o estado real do banco (não depende de closure/refs que podem estar velhos).
    const { data: session } = await supabase
      .from("challenge_sessions")
      .select("current_block_index, ended_at, total_blocks")
      .eq("id", sid)
      .maybeSingle();
    const { data: blocksDb } = await supabase
      .from("hourly_goal_blocks")
      .select("id, hour_index, target_amount, timer_started_at")
      .eq("plan_id", pid)
      .order("hour_index");
    if (!session || !blocksDb || blocksDb.length === 0) return;

    const idx = Math.min(Number(session.current_block_index) || 0, blocksDb.length - 1);
    const curBlock = blocksDb[idx] as { id: string; timer_started_at?: string | null };

    // Reabre a sessão como ativa apontando pro bloco alvo, ajusta o timer dele e deixa o
    // loadData() reidratar tudo (contadores do bloco, segundos restantes, fase) — a mesma
    // lógica testada do "retomar sessão ativa".
    const reabrir = async (targetIdx: number, timerStart: Date, blockId: string) => {
      await supabase
        .from("challenge_sessions")
        .update({ status: "active", ended_at: null, current_block_index: targetIdx } as never)
        .eq("id", sid);
      await supabase
        .from("hourly_goal_blocks")
        .update({ timer_status: "running", timer_started_at: timerStart.toISOString(), timer_paused_at: null, lunch_ends_at: null } as never)
        .eq("id", blockId);
      await loadData();
    };

    // Quantos minutos já foram feitos no bloco atual (fim − início do bloco, limitado a 60).
    let minNoBloco = 0;
    if (session.ended_at && curBlock?.timer_started_at) {
      minNoBloco = Math.max(
        0,
        Math.min(60, Math.round((new Date(session.ended_at).getTime() - new Date(curBlock.timer_started_at).getTime()) / 60000)),
      );
    }

    // 1) Parou no MEIO do bloco atual → retoma NELE, no ponto exato (ex.: 38min feitos → 22 restantes).
    if (minNoBloco < 59.5) {
      const timerStart = new Date(Date.now() - minNoBloco * 60000);
      await reabrir(idx, timerStart, curBlock.id);
      return;
    }

    // 2) Bloco atual cheio, mas ainda há bloco do PLANO à frente → segue pro próximo.
    if (idx + 1 < blocksDb.length) {
      const next = blocksDb[idx + 1] as { id: string };
      await reabrir(idx + 1, new Date(), next.id);
      return;
    }

    // 3) Já era o último bloco e cheio → cria o bônus de +1h (comportamento antigo).
    const lastBlock = blocksDb[blocksDb.length - 1] as { hour_index?: number; target_amount?: number };
    const newHourIndex = (lastBlock?.hour_index ?? blocksDb.length - 1) + 1;
    const targetAmount = lastBlock?.target_amount ?? (dailyGoalRef.current / Math.max(blocksDb.length, 1));
    const now = new Date();
    const { data: newBlock } = await supabase
      .from("hourly_goal_blocks")
      .insert({
        plan_id: pid,
        user_id: userId,
        hour_index: newHourIndex,
        hour_label: "⏱ +1h",
        target_amount: targetAmount,
        achieved_amount: 0,
        is_completed: false,
        timer_status: "running",
        timer_started_at: now.toISOString(),
        valor_dinheiro: 0,
        valor_cartao: 0,
        valor_pix: 0,
        valor_calote: 0,
        valor_gorjeta: 0,
      })
      .select("id")
      .single();
    if (!newBlock) return;
    await supabase
      .from("challenge_sessions")
      .update({ status: "active", ended_at: null, total_blocks: blocksDb.length + 1, current_block_index: blocksDb.length } as never)
      .eq("id", sid);
    // Hora nova começa DO ZERO também nos contadores (vendas/abordagens do bloco).
    setBlockApproaches(0);
    setBlockSalesCount(0);
    await loadData();
  };

  // Apaga todos os dados do dia e volta para idle (começo do zero).
  const restartChallenge = async () => {
    if (!userId || !planIdRef.current) return;
    clearTimer();

    // Usa o dia da SESSÃO (na virada de meia-noite pode ser ontem), não o do relógio.
    const today = planDateRef.current;
    const sid = sessionIdRef.current;
    const pid = planIdRef.current;

    // Apaga challenge_blocks e challenge_session do dia
    const errosReset: unknown[] = [];
    if (sid) {
      const r1 = await supabase.from("challenge_blocks").delete().eq("session_id", sid);
      const r2 = await supabase.from("challenge_sessions").delete().eq("id", sid);
      if (r1.error) errosReset.push(r1.error);
      if (r2.error) errosReset.push(r2.error);
    }

    // Remove blocos de extensão (⏱ +1h) criados durante o dia
    const r3 = await supabase
      .from("hourly_goal_blocks")
      .delete()
      .eq("plan_id", pid)
      .like("hour_label", "⏱%");
    if (r3.error) errosReset.push(r3.error);

    // Zera os valores dos blocos originais
    const r4 = await supabase
      .from("hourly_goal_blocks")
      .update({
        achieved_amount: 0,
        is_completed: false,
        timer_status: "idle",
        timer_started_at: null,
        valor_dinheiro: 0,
        valor_cartao: 0,
        valor_pix: 0,
        valor_calote: 0,
        valor_gorjeta: 0,
      })
      .eq("plan_id", pid);
    if (r4.error) errosReset.push(r4.error);

    // Zera daily_sales do dia
    const r5 = await supabase
      .from("daily_sales")
      .update({ cash_sales: 0, card_sales: 0, pix_sales: 0, tip_sales: 0, total_profit: 0, total_debt: 0 })
      .eq("user_id", userId)
      .eq("date", today);
    if (r5.error) errosReset.push(r5.error);
    if (errosReset.length) avisar.usuario("Não consegui zerar o dia por completo. Tenta de novo.", errosReset, "DEFCON: reiniciar o dia");

    // Recarrega tudo do zero
    await loadData();
  };

  const blockEndTime = blockStartedAt
    ? new Date(blockStartedAt.getTime() + BLOCK_DURATION * 1000)
    : null;

  const currentBlock = blocks[currentBlockIndex] || null;

  return {
    /** itens ainda esperando sinal pra subir (tarja da tela) */
    pendentes,
    /** abriu sem sinal e não há DEFCON de hoje guardado no celular: oferecer o DEFCON offline */
    offlineSemDia,
    phase,
    blocks,
    currentBlock,
    currentBlockIndex,
    dailyGoal,
    totalSold,
    remainingSeconds,
    workedMinutes,
    sessionDistance,
    sessionDate,
    breakRemaining,
    blockStartedAt,
    blockEndTime,
    loading,
    hasPlan,
    lunchPauseUsed,
    lunchPauseRemaining,
    lunchPauseStartedAt,
    /** when the break between blocks / the pause ends (VANT Quick shows these countdowns) */
    breakEndsAt: breakStartedAt ? new Date(breakStartedAt.getTime() + BREAK_DURATION * 1000) : null,
    lunchEndsAt: lunchPauseStartedAt && lunchPauseDuration > 0 ? new Date(lunchPauseStartedAt.getTime() + lunchPauseDuration * 1000) : null,
    pausaMotivo,
    blockApproaches,
    blockSalesCount,
    totalApproaches,
    totalSalesCount,
    /** the DEFCON session of today (VANT Quick tells its Live Activity which session it shows) */
    sessionId,
    // live numbers: sales made on the lock screen reach the app after the report is already open
    blockReportData: blockReportData && blockReportData.blockIndex === currentBlockIndex && currentBlock
      ? { ...blockReportData, approaches: blockApproaches, sales: blockSalesCount,
          soldAmount: currentBlock.valor_dinheiro + currentBlock.valor_cartao + currentBlock.valor_pix + currentBlock.valor_calote }
      : blockReportData,
    sessionSales,
    startChallenge,
    addSale,
    deleteSale,
    addLatePix,
    addTip,
    addApproach,
    addOccurrence,
    endChallenge,
    extendChallenge,
    restartChallenge,
    savePaymentBreakdown,
    startLunchPause,
    skipLunchPause,
    skipBreak,
    dismissBlockReport,
    quickSaleValue: blocks[currentBlockIndex]?.target_amount ?? 0,
  };
}

