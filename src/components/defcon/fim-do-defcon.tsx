/* What happens between "SIM, ENCERRAR" and the exit (Rick, 27/12/2026):
     new account: costs of the day -> ranking race -> report -> what comes next
     everybody else: ranking race -> report, as it always was
   Subscribers, once per phone: on the way out, "quer que eu te chame se você parar uns dias?" (01/01/2027).
   Opening a day that was already closed goes straight to the report. */
import { useRef, useState, type ReactNode } from "react";
import { CustoDoDia, DepoisDoDia, jaViuDepoisDoDia, useGravarCustos, useResumoDoComeco, type CustoDigitado } from "@/features/comeco";
import { CorridaDoFim, prepararSom } from "@/features/corrida-ranking";
import { AvisoNoFim, useVoltaEmDia } from "@/features/volta";
import { avisar } from "@/shared/lib/avisar";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { useFixarNaTela } from "@/shared/onboarding/fixar";

type Etapa = "custo" | "corrida" | "relatorio" | "depois" | "aviso";
const NA_RUA = ["running", "break", "block_report", "lunch_pause"];
const FECHADO = ["finished", "abandoned"];

export interface EtapaDoFim { etapa: Etapa; /** grows at each closing: a day closed again runs again */ vez: number; ir: (e: Etapa) => void; finalizar: () => void }

export function useEtapaDoFim(fase: string, ativo: boolean): EtapaDoFim {
  const [visto, setVisto] = useState(fase);
  const [etapa, ir] = useState<Etapa>("relatorio");
  const [vez, setVez] = useState(0);
  // during the render, not in an effect: the report must not flash before the first step
  if (visto !== fase) {
    setVisto(fase);
    if (ativo && NA_RUA.includes(visto) && FECHADO.includes(fase)) { ir("custo"); setVez(vez + 1); }
  }
  return { etapa, vez, ir, finalizar: () => ir("depois") };
}

interface Props { fim: EtapaDoFim; userId: string; novo: boolean; pronto: boolean; porVenda: number; onSair: () => void; children: ReactNode }

export function FimDoDefcon({ fim, userId, novo, pronto, porVenda, onSair, children }: Props) {
  const fixar = useFixarNaTela();
  useVoltaEmDia(userId, pronto, fim.vez);
  if (fim.etapa === "custo" && novo) return <CustoReal key={fim.vez} userId={userId} onPronto={() => fim.ir("corrida")} />;
  if (fim.etapa === "custo" || fim.etapa === "corrida") {
    return <CorridaDoFim key={fim.vez} userId={userId} vez={fim.vez} pronto={pronto} porVenda={porVenda} onFim={() => fim.ir("relatorio")} />;
  }
  if (fim.etapa === "depois" && novo) {
    // at most one screen a night: whoever saw one of the start goes straight out
    return <DepoisDoDia userId={userId} fixar={fixar} onSair={() => (jaViuDepoisDoDia(userId, getBrazilDate()) ? onSair() : fim.ir("aviso"))} />;
  }
  return (
    <AvisoNoFim userId={userId} saindo={fim.etapa === "depois" || fim.etapa === "aviso"} onSair={onSair}>
      {fim.etapa === "aviso" ? <div className="min-h-[100dvh] bg-black" aria-busy="true" /> : children}
    </AvisoNoFim>
  );
}

function CustoReal({ userId, onPronto }: { userId: string; onPronto: () => void }) {
  const { data: resumo } = useResumoDoComeco(userId);
  const gravar = useGravarCustos(userId);
  const falhou = useRef(false);
  const salvar = async (custos: CustoDigitado[]) => {
    prepararSom();
    try {
      if (!navigator.onLine) throw new Error("sem sinal");
      await gravar.mutateAsync(custos);
    } catch (e) {
      // the second failure lets the person go: the report cannot be held by the signal
      avisar.usuario(falhou.current ? "O custo não foi salvo. Anota depois no botão Custo do Foco." : "Não consegui salvar o custo. Tenta de novo.", e, "fim do DEFCON: salvar custo");
      if (!falhou.current) { falhou.current = true; return; }
    }
    onPronto();
  };
  return <CustoDoDia jaAnotado={resumo?.gasto_hoje ?? 0} salvando={gravar.isPending} onPronto={(c) => void salvar(c)} />;
}
