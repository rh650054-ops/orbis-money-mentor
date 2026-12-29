/* The race inside the real closing. It never holds the report: switched off, out of the ranking, without
   signal or slow, the report opens straight away. */
import { useEffect, useRef } from "react";
import { avisar } from "@/shared/lib/avisar";
import { useCorridaRanking } from "../api/use-corrida-ranking";
import { CorridaRanking } from "./corrida-ranking";

const ESPERA_MAX = 5000;

interface Props { userId: string; /** changes at each closing */ vez: number; /** every sale of the day already reached the server */ pronto: boolean; porVenda: number; onFim: () => void }

export function CorridaDoFim({ userId, vez, pronto, porVenda, onFim }: Props) {
  const { data, error, isPending } = useCorridaRanking(userId, vez, pronto);
  const sair = useRef(onFim);
  sair.current = onFim;
  const nada = !isPending && !data;
  useEffect(() => {
    if (error) avisar.silencioso("corrida do ranking: segue pro relatório", error);
    if (nada) sair.current();
  }, [nada, error]);
  useEffect(() => {
    if (!isPending) return;
    // no signal: straight to the report
    if (!navigator.onLine) { sair.current(); return; }
    const t = window.setTimeout(() => sair.current(), ESPERA_MAX);
    return () => window.clearTimeout(t);
  }, [isPending]);
  if (!data) return <div className="min-h-[100dvh]" style={{ background: "#070603" }} aria-busy="true" />;
  return <CorridaRanking corrida={data} porVenda={porVenda} onFim={onFim} />;
}
