/* E5: the pending-expenses card wired to the server, for the Resumo. Looks at this month and the
   previous one (an answer about October still changes October's result). Nothing for an account
   not released (the server answers null). */
import { getBrazilDate, getBrazilMonthStart } from "@/shared/lib/date-utils";
import { useDecidirDespesa, useDespesasPendencias } from "../api/use-despesas-pendencias";
import { DespesasPendentes, inicioMesAnterior } from "./despesas-pendentes";


export function DespesasPendentesResumo({ liberado }: { liberado: boolean }) {
  const ate = getBrazilDate();
  const de = inicioMesAnterior(getBrazilMonthStart());
  const q = useDespesasPendencias(de, ate, liberado);
  const { decidir, desfazer } = useDecidirDespesa();
  if (!liberado || !q.data) return null;
  return (
    <DespesasPendentes pendencias={q.data} ocupado={decidir.isPending || desfazer.isPending}
      onDecidir={(p, decisao) => decidir.mutateAsync({ p, decisao })} onDesfazer={(p, decisao) => desfazer.mutateAsync({ p, decisao })} />
  );
}
