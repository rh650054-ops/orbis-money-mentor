/* The REAL Foco screens, fed by the in-memory practice engine: nothing reaches the database. */
import { useEffect, useRef } from "react";
import { DefconRunning } from "@/components/defcon/DefconRunning";
import { DefconStartScreen } from "@/components/defcon/DefconStartScreen";
import DefconTour from "@/components/defcon/DefconTour";
import { useDefconOnboarding } from "@/hooks/useDefconOnboarding";
import { DicaPrimeiraVenda } from "./dica-primeira-venda";

interface Props { treino?: boolean; diaria: number; horas: number; valorHora: number; onVendeu: (valor: number) => void; onSair: () => void }

export function FocoTeste({ treino = false, diaria, horas, valorHora, onVendeu, onSair }: Props) {
  const d = useDefconOnboarding(undefined);
  const avisou = useRef(false);
  const vendeu = d.totalSalesCount > 0;

  useEffect(() => {
    if (treino || !vendeu || avisou.current) return;
    avisou.current = true;
    const id = window.setTimeout(() => onVendeu(d.totalSold), 1400);
    return () => window.clearTimeout(id);
    // the first sale fires it once; later re-renders must not restart the clock
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendeu, treino]);
  useEffect(() => { if (d.phase === "finished") onSair(); }, [d.phase, onSair]);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background">
      {d.phase === "idle" ? (
        <DefconStartScreen dailyGoal={diaria} totalBlocks={horas} onStart={() => void d.startChallenge()} onExit={onSair} onboardingMode={treino} primeiroDia={!treino} />
      ) : (
        <DefconRunning
          userId="" onboardingMode
          dailyGoal={diaria} totalSold={d.totalSold} totalBlocks={horas}
          currentBlock={{ ...d.currentBlock, target_amount: valorHora }} currentBlockIndex={0}
          remainingSeconds={d.remainingSeconds} blockStartedAt={d.blockStartedAt} blockEndTime={d.blockEndTime}
          lunchPauseUsed={d.lunchPauseUsed} blockApproaches={d.blockApproaches} totalApproaches={d.totalApproaches}
          totalSalesCount={d.totalSalesCount} blockSalesCount={d.blockSalesCount}
          onAddSale={(valor, metodo) => void d.addSale(valor, metodo)} onAddTip={(v) => void d.addTip(v)} onAddApproach={d.addApproach}
          onAddOccurrence={() => void d.addOccurrence()} onLunchPause={() => void d.startLunchPause()} onEnd={() => void d.endChallenge()}
          onTreinoCusto={d.addCost} quickSaleValue={treino ? d.quickSaleValue : undefined}
        />
      )}
      {treino && <DefconTour phase={d.phase} totalApproaches={d.totalApproaches} totalSalesCount={d.totalSalesCount} totalCost={d.totalCost} onConcluir={onSair} />}
      {!treino && d.phase === "running" && !vendeu && <DicaPrimeiraVenda />}
    </div>
  );
}
