/* VANT Focus follows the DEFCON (like VANT Quick mirrors it): the chosen apps are blocked while a
   session is on (blocks and pauses) and released when it ends, unless the seller switched the blocker
   off or used the emergency exit in this session. Off in the practice run. Never blocks the DEFCON. */
import { useEffect, useRef } from "react";
import { definirContaFoco } from "../api/ponte";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";
import { decidir } from "../lib/regras";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { focoLigado, jornada, lerSessao } from "../lib/sessao";

export interface DefconParaFoco { loading: boolean; phase: string; sessionDate?: string | null }

export function useFocoDefcon(conta: string | null, d: DefconParaFoco) {
  definirContaFoco(conta);  // before the first read: decides the demonstration for this account
  const estado = useEstadoFoco();
  const acao = useAcaoFoco();
  const enviando = useRef(false);
  const ultima = useRef<{ fazer: string; t: number } | null>(null);
  const fazer = decidir({
    fase: d.phase, carregando: !conta || d.loading || estado.isLoading,
    estado: estado.data, ligado: focoLigado(conta), emergencia: conta ? lerSessao(jornada(conta, d.sessionDate, getBrazilDate())).emergencia : false,
  });
  useEffect(() => {
    if (!fazer || enviando.current) return;
    // a native refusal leaves the state as it was: try the same thing again only after 30 s
    if (ultima.current?.fazer === fazer && Date.now() - ultima.current.t < 30_000) return;
    ultima.current = { fazer, t: Date.now() };
    enviando.current = true;
    acao.mutate(fazer === "iniciar" ? { tipo: "iniciar" } : { tipo: "encerrar", motivo: "fim" }, { onSettled: () => { enviando.current = false; } });
  }, [fazer, acao]);
}
