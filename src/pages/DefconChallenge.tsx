import { useVantQuickDefcon } from "@/features/vant-quick";
import { FocoAoVivo, FocoLinhaInicio, jornadaFoco, useFocoDefcon } from "@/features/vant-focus";
import { useEffect, useMemo, useRef, useState } from "react";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { useDefconChallenge } from "@/hooks/useDefconChallenge";
import { useMetaDoDia } from "@/hooks/useMetaDoDia";
import { useDistanceTracker } from "@/hooks/useDistanceTracker";
import { useDefconOnboarding } from "@/hooks/useDefconOnboarding";
import { useDefconPresence } from "@/hooks/useDefconPresence";
import { useX1DefconAlert } from "@/app/so-web";
import DefconTour, { TreinoConcluido } from "@/components/defcon/DefconTour";
import { DicaPrimeiraVenda, FimDoTreino, useComeco } from "@/features/comeco";
import { FimDoDefcon, useEtapaDoFim } from "@/components/defcon/fim-do-defcon";
import { prepararSom } from "@/features/corrida-ranking";
import FirstTimeCard from "@/components/FirstTimeCard";
import { DefconStartScreen } from "@/components/defcon/DefconStartScreen";
import { DefconRunning } from "@/components/defcon/DefconRunning";
import { DefconBreak } from "@/components/defcon/DefconBreak";
import { DefconEndScreen } from "@/components/defcon/DefconEndScreen";
import { DefconCargaDoDia } from "@/components/defcon/DefconCargaDoDia";
import { useAcessoProdutosQuery } from "@/features/produtos";
import { DefconLunchPause } from "@/components/defcon/DefconLunchPause";
import { DefconBlockReport } from "@/components/defcon/DefconBlockReport";
import { DefconSinalSheet } from "@/components/defcon/DefconSinalSheet";
import { ALVO_IOS } from "@/shared/lib/alvo";
import { DepoisDaPermissao } from "@/features/consentimento-ia";

export default function DefconChallenge() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const treino = params.get("treino") === "1";
  const primeiroDia = params.get("primeiro") === "1"; // veio direto do onboarding
  // "RETOMAR MEU LUGAR" (Foco, Lote 4): /defcon?mais=1 volta o DEFCON encerrado por mais uma hora
  const maisUmaHora = params.get("mais") === "1";
  const estendeuRef = useRef(false);
  const { user, loading: authLoading } = useAuth();
  // 25/10: ticket médio (meta do dia) pra mostrar a meta da hora em quantidade de vendas
  const { meta: metaDoDia } = useMetaDoDia(user?.id, getBrazilDate());
  // 23/10/2026: produto e estoque são do Pro — Essencial começa direto, sem a Carga do dia
  const acessoProdutos = useAcessoProdutosQuery(user?.id);
  const semCarga = acessoProdutos.data?.liberado === false;
  const realDefcon = useDefconChallenge(treino ? undefined : user?.id);
  // VANT Quick (iPhone): widget taps run through THIS instance's own sale/approach code; the session
  // is mirrored to the widget and the Live Activity. Off in the practice run.
  useVantQuickDefcon(treino ? null : user?.id ?? null, realDefcon);
  // VANT Focus (29/11/2026): the chosen apps are blocked while the DEFCON runs. Off in the practice run.
  useFocoDefcon(treino ? null : user?.id ?? null, realDefcon);
  const onbDefcon = useDefconOnboarding(user?.id);
  const defcon: any = treino ? onbDefcon : realDefcon;
  // 27/12 (Rick): new accounts — short practice run, its own ending, and the new closing of the day
  const { data: comeco, isLoading: lendoComeco } = useComeco(user?.id);
  const novo = !!comeco?.novo;
  const fim = useEtapaDoFim(defcon.phase, !treino);
  // came from "COMEÇAR A VENDER" at the end of the practice run: the real day starts by itself, once
  const comecar = params.get("comecar") === "1";
  const comecouRef = useRef(false);
  useEffect(() => {
    if (treino || !comecar || comecouRef.current || defcon.loading || !defcon.hasPlan || !defcon.blocks.length) return;
    comecouRef.current = true;
    navigate("/defcon?primeiro=1", { replace: true });
    if (defcon.phase === "idle") void defcon.startChallenge();
  }, [treino, comecar, defcon, navigate]);
  // Treino guiado: quando o tour termina (ou o usuário ENCERRA no treino), mostra o
  // card "treino concluído", marca o passo do checklist e volta pro início.
  const [treinoConcluido, setTreinoConcluido] = useState(false);
  const concluirTreino = (rota: string = "/") => {
    try { if (user?.id) localStorage.setItem(`orbis_defcon_tour_ok_${user.id}`, "1"); } catch (e) { avisar.silencioso("DefconChallenge: marcar treino concluído", e); }
    navigate(rota, { replace: true });
  };

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [user, authLoading, navigate]);

  // Tick de 30s: faz a comparação "sessão é de ontem?" re-rodar e o modal da virada
  // aparecer NA HORA em que passa da meia-noite (não só num reload).
  const [, setMidnightTick] = useState(0);
  // Etapa 1 da Onda 2: "Encerrar" pede confirmação antes de fechar o dia
  const [confirmarFim, setConfirmarFim] = useState(false);
  // CARGA DO DIA (voltou 20/10, Rick: "aparecia certinho o tanto de produtos que você vai
  // levar, o valor de cada produto"). Tinha saído em 18/10; e o "Atualizar estoque" do Foco
  // saiu em 19/10 — sem ela não sobrava lugar pra dizer o que vai pra rua.
  // Iniciar → Modo Desafio → COMEÇAR → Carga do dia → DEFCON.
  const [cargaAberta, setCargaAberta] = useState(false);
  const [comecando, setComecando] = useState(false);
  // Primeiro DEFCON da vida + nenhum produto cadastrado → pula a carga (decisão 05/09:
  // a primeira venda tem que vir em minutos). No treino também não tem carga.
  const [pulaCarga, setPulaCarga] = useState<boolean | null>(null);
  useEffect(() => {
    if (!user?.id || treino) { setPulaCarga(false); return; }
    let vivo = true;
    (async () => {
      const [{ count: sessoes }, { count: produtos }] = await Promise.all([
        supabase.from("challenge_sessions").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_active", true),
      ]);
      if (vivo) setPulaCarga((sessoes ?? 0) === 0 && (produtos ?? 0) === 0);
    })().catch(() => { if (vivo) setPulaCarga(false); });
    return () => { vivo = false; };
  }, [user?.id, treino]);
  useEffect(() => {
    const id = setInterval(() => setMidnightTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // GPS: mede a distância REAL andada só enquanto o bloco está rodando (pausa no intervalo/almoço).
  const { distanceMeters } = useDistanceTracker(!treino && defcon.phase === "running");
  const distLatest = useRef(0);
  distLatest.current = distanceMeters;
  // Ao vivo usa o tracker; num reload de sessão encerrada usa o valor salvo no banco.
  const distToShow = distanceMeters > 0 ? distanceMeters : (defcon.sessionDistance || 0);
  // Ao terminar/encerrar, grava a distância na sessão (pro relatório e histórico).
  useEffect(() => {
    if (treino) return;
    if ((defcon.phase === "finished" || defcon.phase === "abandoned") && defcon.sessionId) {
      void supabase.from("challenge_sessions").update({ distance_meters: Math.round(distLatest.current) } as never).eq("id", defcon.sessionId)
        .then(({ error }) => { if (error) avisar.erro("DefconChallenge: gravar distância da sessão", error); });
    }
  }, [defcon.phase, defcon.sessionId, treino]);

  // RETOMAR MEU LUGAR: chegou com ?mais=1 e o dia está encerrado → mais uma hora, uma vez só.
  useEffect(() => {
    if (treino || !maisUmaHora || estendeuRef.current) return;
    if (defcon.phase !== "finished" && defcon.phase !== "abandoned") return;
    estendeuRef.current = true;
    navigate("/defcon", { replace: true });
    void defcon.extendChallenge?.();
  }, [defcon.phase, maisUmaHora, treino, navigate, defcon]);

  // Valor da "venda rápida" = valor mais frequente do dia (mesmo critério dos
  // botões de venda rápida na tela). 0 = ainda sem nenhuma venda registrada.
  const quickSaleAmount = useMemo(() => {
    const sales = (defcon.sessionSales || []) as Array<{ amount?: number }>;
    const freq = new Map<number, number>();
    for (const s of sales) {
      const a = Number(s?.amount) || 0;
      if (a > 0) freq.set(a, (freq.get(a) || 0) + 1);
    }
    let best = 0;
    let bestN = 0;
    freq.forEach((n, val) => {
      if (n > bestN) {
        bestN = n;
        best = val;
      }
    });
    return best;
  }, [defcon.sessionSales]);

  // Registra uma venda E dispara a notificação "Venda realizada" com o valor EXATO
  // (no momento da venda, sem depender de recarregar a lista — senão pegava o valor
  // da venda anterior). Vale pra venda no app e pra venda rápida pela notificação.
  const handleAddSale = (
    amount: number,
    method: "dinheiro" | "pix" | "cartao" = "dinheiro",
    produto?: { id: string; qty: number } | null,
  ) => {
    defcon.addSale(amount, method, produto);
    // Só avisa quando o app NÃO está na frente. Com a tela aberta o vendedor
    // já viu a venda entrar — a notificação por cima era barulho em cima do
    // que ele acabou de fazer. Fora do app, ela continua útil.
    const appEscondido = typeof document === "undefined" || document.visibilityState === "hidden";
    if (
      !treino &&
      amount > 0 &&
      appEscondido &&
      defcon.phase === "running" &&
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.ready
        .then((reg) => reg.active?.postMessage({ type: "orbis-venda-realizada", data: { amount } }))
        .catch(() => {});
    }
  };

  // Notificação na tela bloqueada (Android: botões; iPhone: 2 notificações de toque).
  // Fica visível durante toda a sessão (running + intervalos) e some ao terminar —
  // assim não re-emite a cada bloco (o que duplicaria no iPhone).
  const defconAtivo =
    !treino && ["running", "break", "block_report", "lunch_pause"].includes(defcon.phase);

  // Marca o usuário como "online" no ranking enquanto ele estiver no DEFCON.
  useDefconPresence(user?.id, defconAtivo);

  // Alerta de X1: notificação quando o oponente passa você + estado ao vivo pro
  // widget DENTRO da tela (faixa de placar + banner de virada com vibração).
  const x1Live = useX1DefconAlert(user?.id, defconAtivo);

  /* NOTIFICAÇÃO DE VENDA RÁPIDA / ABORDAGEM — DESLIGADA (Rick, 09/09).
     Ela aparecia sozinha toda vez que o app abria e virou barulho: o vendedor
     não pediu, não escolheu a hora, e ela competia com o que ele estava fazendo.
     O hook continua no repositório; religar é descomentar este bloco.
  useDefconQuickNotification(defconAtivo, {
    totalSales: defcon.totalSalesCount ?? 0,
    totalApproaches: defcon.totalApproaches ?? 0,
    quickValue: quickSaleAmount,
    onVenda: () => { if (quickSaleAmount > 0) handleAddSale(quickSaleAmount, "pix"); },
    onAbordagem: () => defcon.addApproach(),
  }); */
  // quickSaleAmount segue calculado: a venda rápida ainda é usada dentro do DEFCON,
  // e religar a notificação é só descomentar o bloco acima.
  void quickSaleAmount;

  if (authLoading || defcon.loading || !user) {
    return <CarregandoDefcon />;
  }

  // SEM SINAL e sem DEFCON de hoje guardado no celular (ou tentou começar sem sinal):
  // o caminho é o DEFCON offline, que guarda tudo no aparelho e sobe sozinho depois.
  if (defcon.offlineSemDia && (!defcon.hasPlan || defcon.phase === "idle")) {
    return <SemSinalParaComecar onOffline={() => navigate("/offline")} onVoltar={() => navigate("/daily-goals")} />;
  }

  if (!defcon.hasPlan) {
    return (
      <div className="min-h-[100dvh] bg-black pt-safe pb-safe flex flex-col items-center justify-center px-6">
        <div className="text-6xl mb-6">⚠️</div>
        <h1 className="text-2xl font-bold text-white mb-3">Sem plano hoje</h1>
        <p className="text-sm text-neutral-500 font-mono text-center mb-8">
          Vá até o Ritmo para criar seu plano do dia antes de iniciar o DEFCON 4.
        </p>
        <button
          onClick={() => navigate("/daily-goals")}
          className="h-14 px-8 bg-neutral-900 border border-neutral-700 text-white font-bold rounded-xl active:scale-95 transition-transform"
        >
          IR PARA O RITMO
        </button>
      </div>
    );
  }

  const handleExit = () => navigate("/daily-goals");

  // Inicia o DEFCON. Pede a permissão de notificação AQUI, dentro do toque — porque
  // o iPhone só mostra o prompt se ele for disparado por um gesto do usuário. Sem
  // isso, quem está no iOS nunca era perguntado e a notificação de venda/abordagem
  // (e a de "venda realizada") não aparecia. Espera a resposta antes de começar,
  // assim a sessão já arranca com a permissão resolvida.
  const handleStart = async () => {
    try {
      // new accounts already answered about the notices; the practice run does not ask again
      if (!(treino && novo) && typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
        await Notification.requestPermission();
      }
    } catch (e) {
      avisar.silencioso("DefconChallenge: pedir permissão de notificação", e);
    }
    defcon.startChallenge();
  };

  const screen = (() => {
  switch (defcon.phase) {
    case "idle":
      if (cargaAberta && !treino) {
        return (
          <DefconCargaDoDia
            userId={user.id}
            dailyGoal={defcon.dailyGoal}
            starting={comecando}
            onComecar={async () => { setComecando(true); try { await handleStart(); } finally { setComecando(false); setCargaAberta(false); } }}
          />
        );
      }
      return (
        <DefconStartScreen
          dailyGoal={defcon.dailyGoal}
          totalBlocks={defcon.blocks.length}
          onStart={treino || semCarga || pulaCarga || (pulaCarga === null && primeiroDia) ? handleStart : () => setCargaAberta(true)}
          onExit={handleExit}
          onboardingMode={treino}
          primeiroDia={primeiroDia && !treino}
          extra={ALVO_IOS || treino ? undefined : <FocoLinhaInicio conta={user.id} />}
        />
      );

    case "running":
      return (
        <DefconRunning
          userId={user.id}
          dailyGoal={defcon.dailyGoal}
          totalSold={defcon.totalSold}
          currentBlock={defcon.currentBlock}
          currentBlockIndex={defcon.currentBlockIndex}
          totalBlocks={defcon.blocks.length}
          remainingSeconds={defcon.remainingSeconds}
          blockStartedAt={defcon.blockStartedAt}
          blockEndTime={defcon.blockEndTime}
          lunchPauseUsed={defcon.lunchPauseUsed}
          blockApproaches={defcon.blockApproaches}
          totalApproaches={defcon.totalApproaches}
          totalSalesCount={defcon.totalSalesCount}
          blockSalesCount={defcon.blockSalesCount}
          onAddSale={handleAddSale}
          onAddTip={defcon.addTip}
          onAddApproach={defcon.addApproach}
          onAddOccurrence={defcon.addOccurrence}
          onEnd={treino ? defcon.endChallenge : () => setConfirmarFim(true)}
          onLunchPause={defcon.startLunchPause}
          sessionSales={defcon.sessionSales}
          onDeleteSale={defcon.deleteSale}
          onboardingMode={treino}
          onTreinoCusto={treino ? defcon.addCost : undefined}
          quickSaleValue={defcon.quickSaleValue}
          x1Live={treino ? undefined : x1Live}
          ticket={metaDoDia?.ticket ?? null}
          foco={ALVO_IOS || treino ? undefined : <FocoAoVivo sessao={jornadaFoco(user.id, defcon.sessionDate, getBrazilDate())} />}
        />
      );

    case "block_report":
      return defcon.blockReportData ? (
        <DefconBlockReport
          blockIndex={defcon.blockReportData.blockIndex}
          approaches={defcon.blockReportData.approaches}
          sales={defcon.blockReportData.sales}
          soldAmount={defcon.blockReportData.soldAmount}
          distanceMeters={distToShow}
          totalSalesCount={defcon.totalSalesCount}
          onContinue={defcon.dismissBlockReport}
        />
      ) : null;

    case "break":
      return (
        <DefconBreak
          breakRemaining={defcon.breakRemaining}
          currentBlockIndex={defcon.currentBlockIndex}
          blockSold={defcon.currentBlock?.achieved_amount || 0}
          onSkip={defcon.skipBreak}
        />
      );

    case "lunch_pause":
      return (
        <DefconLunchPause
          lunchPauseRemaining={defcon.lunchPauseRemaining}
          totalSold={defcon.totalSold}
          onSkip={defcon.skipLunchPause}
          motivo={defcon.pausaMotivo}
          startedAt={defcon.lunchPauseStartedAt}
        />
      );

    case "finished":
    case "abandoned":
      if (treino) return null; // no treino, o card "treino concluído" cobre a tela
      return (
        <FimDoDefcon fim={fim} userId={user.id} novo={novo} pronto={(defcon.pendentes ?? 0) === 0}
          porVenda={defcon.totalSalesCount > 0 ? defcon.totalSold / defcon.totalSalesCount : 0} onSair={handleExit}>
          {/* RELATÓRIO ANTIGO DE VOLTA (Rick, 09/09): o fechamento em 3 passos
              (DefconFechamento) ficou estranho pra ele. Voltamos pro padrão antigo,
              que segue no repositório — rollback é trocar o import de novo.
              O Cobrador de Calote e a conciliação foram portados pra cá. */}
          <DefconEndScreen
            phase={defcon.phase}
            totalBlocks={defcon.blocks.length}
            totalSold={defcon.totalSold}
            dailyGoal={defcon.dailyGoal}
            workedMinutes={defcon.workedMinutes ?? (defcon.currentBlockIndex * 60 + Math.min(60, Math.max(0, Math.round((60 * 60 - defcon.remainingSeconds) / 60))))}
            totalApproaches={defcon.totalApproaches}
            totalSalesCount={defcon.totalSalesCount}
            userId={user.id}
            onSaveBreakdown={defcon.savePaymentBreakdown}
            comecoNovo={novo}
            onExit={novo ? fim.finalizar : handleExit}
            onExtend={treino ? undefined : defcon.extendChallenge}
            onRestart={treino ? undefined : defcon.restartChallenge}
          />
          {/* Popup do extrato do dia — ao terminar OU sair do DEFCON (não no treino). */}
          {/* Caça-Sinal: "seu ponto de hoje" — 1 toque, liga o DEFCON a um semáforo */}
          {["finished", "abandoned"].includes(defcon.phase) && !treino && defcon.sessionId && (
            <DepoisDaPermissao><DefconSinalSheet sessionId={String(defcon.sessionId)} userId={user.id} totalSold={Number(defcon.totalSold) || 0} /></DepoisDaPermissao>
          )}
        </FimDoDefcon>
      );

    default:
      return null;
  }
  })();

  // VIRADA DE MEIA-NOITE: sessão ainda aberta de ONTEM (madrugada). Primeiro PERGUNTA
  // ("continuar vendendo ou encerrar?"); depois da escolha, fica só a faixa lembrando.
  const overnight =
    !treino &&
    defcon.sessionDate &&
    defcon.sessionDate < getBrazilDate() &&
    ["running", "break", "block_report", "lunch_pause"].includes(defcon.phase);
  const overnightLabel = defcon.sessionDate
    ? new Date(defcon.sessionDate + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
    : "";
  const askKey = user && defcon.sessionDate ? `orbis_midnight_ask_${user.id}_${defcon.sessionDate}` : null;
  // O try/catch não é frescura: em navegador com dados do site bloqueados
  // (iOS no modo restrito, webview de dentro do Instagram) o localStorage
  // ESTOURA em vez de devolver null — e isso aqui roda no meio do render,
  // então a tela inteira do DEFCON virava tela branca.
  const jaPerguntou = (() => {
    if (!askKey) return true;
    try { return localStorage.getItem(askKey) === "1"; } catch { return true; }
  })();
  const mostrarPergunta = Boolean(overnight && !jaPerguntou);
  const marcarPerguntado = () => { try { if (askKey) localStorage.setItem(askKey, "1"); } catch (e) { avisar.silencioso("DefconChallenge: marcar pergunta da virada", e); } setMidnightTick((t) => t + 1); };

  return (
    <>
      {/* Encerrar o dia — confirmação (tela 7 do fluxo aprovado) */}
      {confirmarFim && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center px-4 pb-8" style={{ background: "rgba(0,0,0,.86)" }} role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-[24px] border p-6" style={{ background: "var(--orbis-surface)", borderColor: "rgba(255,255,255,.12)" }}>
            <p className="font-display text-[19px] font-extrabold text-center">Encerrar o desafio?</p>
            <p className="text-[13px] text-center mt-2 leading-relaxed" style={{ color: "var(--orbis-fg-2)" }}>
              Você fecha o dia e vê seu relatório completo. Dá pra reabrir depois.
            </p>
            <button onClick={() => { prepararSom(); setConfirmarFim(false); void defcon.endChallenge(); }}
              className="w-full h-[52px] rounded-[16px] mt-5 font-extrabold text-[15px] active:scale-[.98] transition"
              style={{ background: "#E5737F", color: "#1A0A0C" }}>SIM, ENCERRAR</button>
            <button onClick={() => setConfirmarFim(false)} className="w-full h-11 mt-2 text-[13.5px] font-semibold" style={{ color: "var(--orbis-fg-3)" }}>Voltar</button>
          </div>
        </div>
      )}

      {/* Pergunta da virada: continuar no mesmo desafio ou encerrar de vez? */}
      {mostrarPergunta && (
        <div className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center px-6">
          <div className="w-full max-w-sm rounded-2xl bg-neutral-900 border border-amber-500/40 p-5 space-y-4">
            <div className="text-center">
              <div className="text-4xl mb-2">🕛</div>
              <p className="text-lg font-black text-white">Passou da meia-noite!</p>
              <p className="text-sm text-neutral-300 mt-2 leading-relaxed">
                Você ainda está no DEFCON do dia <b className="text-amber-400">{overnightLabel}</b>.
                Quer <b>continuar vendendo</b> nele (pode seguir mais blocos — tudo conta pro dia {overnightLabel})
                ou <b>encerrar agora</b>?
              </p>
            </div>
            <button
              onClick={marcarPerguntado}
              className="w-full py-3 rounded-xl bg-amber-500 text-black font-black text-sm active:scale-[0.98] transition"
            >
              CONTINUAR VENDENDO — conta pro dia {overnightLabel}
            </button>
            <button
              onClick={() => { marcarPerguntado(); defcon.endChallenge(); }}
              className="w-full py-3 rounded-xl border border-neutral-700 text-neutral-300 font-bold text-sm active:scale-[0.98] transition"
            >
              Encerrar agora — fecha o dia {overnightLabel} de vez
            </button>
            <p className="text-[11px] text-neutral-500 text-center leading-relaxed">
              Depois de encerrar é definitivo: o próximo DEFCON já começa no novo dia, do zero.
            </p>
          </div>
        </div>
      )}
      {/* Faixa-lembrete enquanto a sessão de ontem segue aberta */}
      {overnight && jaPerguntou && (
        <div className="fixed top-0 inset-x-0 z-[60] bg-amber-500/95 text-black text-[12px] font-semibold px-4 py-2 text-center" style={{ paddingTop: "max(env(safe-area-inset-top), 8px)" }}>
          🕛 Este DEFCON é de {overnightLabel} — tudo conta pra esse dia até você ENCERRAR.
        </div>
      )}
      {/* the ending of the practice run is full screen: nothing of the DEFCON stays behind it */}
      {!(treino && novo && treinoConcluido) && screen}
      {primeiroDia && !treino && defcon.phase === "running" && defcon.totalSalesCount === 0 && <DepoisDaPermissao><DicaPrimeiraVenda /></DepoisDaPermissao>}
      {treino && user && !treinoConcluido && !["finished", "abandoned"].includes(defcon.phase) && (
        <DepoisDaPermissao><DefconTour
          phase={defcon.phase}
          totalApproaches={defcon.totalApproaches ?? 0}
          totalSalesCount={defcon.totalSalesCount ?? 0}
          totalCost={defcon.totalCost ?? 0}
          curto={novo}
          onConcluir={() => setTreinoConcluido(true)}
        /></DepoisDaPermissao>
      )}
      {treino && comeco && novo && (treinoConcluido || defcon.phase === "finished") && (
        <FimDoTreino userId={user.id} estado={comeco} depois={params.get("depois") === "agora" ? "agora" : "marcado"} preco={defcon.quickSaleValue || 10}
          onVender={() => concluirTreino("/defcon?primeiro=1&comecar=1")} onInicio={() => concluirTreino("/")} />
      )}
      {treino && user && !novo && (treinoConcluido || ["finished", "abandoned"].includes(defcon.phase)) && (
        <TreinoConcluido
          vendido={defcon.totalSold ?? 0}
          vendas={defcon.totalSalesCount ?? 0}
          custo={defcon.totalCost ?? 0}
          onRanking={() => concluirTreino("/ranking?depoisTreino=1")}
          onPainel={() => concluirTreino("/")}
        />
      )}
      {/* Card de 1ª vez do DEFCON (rota fora do layout, então renderiza aqui):
          venda em 2 toques, offline continua registrando, encerrar o dia. */}
      {!treino && user && !novo && !lendoComeco && <FirstTimeCard tela="defcon" userId={user.id} />}
      {!treino && <TarjaFila pendentes={defcon.pendentes} />}
    </>
  );
}

/* TARJA DA FILA (19/10/2026): o DEFCON grava tudo no celular primeiro. Enquanto o
   carteiro não levou pro servidor, uma tarja discreta avisa — sem travar nada. */
function TarjaFila({ pendentes }: { pendentes: number }) {
  if (pendentes <= 0) return null;
  return (
    <div className="fixed inset-x-0 z-[60] flex justify-center px-3 pointer-events-none" style={{ bottom: "calc(env(safe-area-inset-bottom) + 10px)" }}>
      <div role="status" className="rounded-full px-3.5 py-1.5 text-[11.5px] font-bold"
        style={{ background: "rgba(17,17,17,.94)", border: "1px solid rgba(245,184,0,.35)", color: "#F4F1EA" }}>
        ⏳ {pendentes} {pendentes === 1 ? "venda esperando" : "vendas esperando"} sinal · já está salvo no celular
      </div>
    </div>
  );
}

function SemSinalParaComecar({ onOffline, onVoltar }: { onOffline: () => void; onVoltar: () => void }) {
  return (
    <div className="min-h-[100dvh] bg-black pt-safe pb-safe flex flex-col items-center justify-center px-6 text-center">
      <div className="text-5xl mb-5">📵</div>
      <h1 className="text-2xl font-bold text-white mb-3">Sem sinal agora</h1>
      <p className="text-sm text-neutral-400 mb-8 max-w-xs leading-relaxed">
        O DEFCON offline funciona igual: venda, abordagem, gorjeta, pausa e encerrar. Tudo fica salvo no celular e sobe sozinho quando o sinal voltar.
      </p>
      <button type="button" onClick={onOffline} className="orbis-cta w-full max-w-xs">ABRIR DEFCON OFFLINE</button>
      <button type="button" onClick={onVoltar} className="mt-4 text-[13px] font-semibold text-neutral-500">voltar</button>
    </div>
  );
}

/* ============================================================
   TELA DE CARGA QUE NÃO PRENDE NINGUÉM (Rick, 13/09/2026)

   Relato do vendedor: "tu bloqueia o telefone ou sai do app pra responder
   uma mensagem, quando volta fica mais de 10 minutos pra poder voltar,
   tem que fechar". O navegador congela a aba; a consulta que estava no ar
   nunca responde e a tela ficava em "CARREGANDO DEFCON 4..." pra sempre.

   Agora, passados 8 segundos, aparece a saída: um botão pra recarregar.
   O app também refaz a carga sozinho quando volta pro primeiro plano.
   ============================================================ */
function CarregandoDefcon() {
  const [demorou, setDemorou] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setDemorou(true), 8000);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="min-h-[100dvh] bg-black pt-safe pb-safe flex flex-col items-center justify-center px-8 text-center">
      <div className="text-2xl font-mono text-destructive animate-pulse">
        CARREGANDO DEFCON 4...
      </div>
      {demorou && (
        <>
          <p className="mt-6 text-sm text-neutral-400 max-w-xs leading-snug">
            O sinal travou na volta pro app. Suas vendas estão salvas — é só recarregar.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 h-12 px-7 rounded-xl font-black text-sm bg-white text-black active:scale-95 transition-transform"
          >
            RECARREGAR
          </button>
        </>
      )}
    </div>
  );
}
