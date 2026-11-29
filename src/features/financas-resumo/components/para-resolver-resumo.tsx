/* E8: the "Para resolver" card wired to the server (expenses: this month and the previous one;
   money to receive: last 60 days). Nothing for an account not released (the server answers null). */
import { getBrazilDate, getBrazilDateDaysAgo, getBrazilMonthStart } from "@/shared/lib/date-utils";
import { useBaixarCalote, useCalotesPendentes } from "../api/use-calotes";
import { useDecidirDespesa, useDespesasPendencias } from "../api/use-despesas-pendencias";
import { inicioMesAnterior } from "./despesas-pendentes";
import { ParaResolver } from "./para-resolver";

export function ParaResolverResumo({ liberado }: { liberado: boolean }) {
  const g = useDespesasPendencias(inicioMesAnterior(getBrazilMonthStart()), getBrazilDate(), liberado);
  const r = useCalotesPendentes(getBrazilDateDaysAgo(60), liberado);
  const { decidir, desfazer } = useDecidirDespesa();
  const { baixar, desfazer: desfazerBaixa } = useBaixarCalote();
  if (!liberado || (!g.data && !r.data)) return null;
  return (
    <ParaResolver gastos={g.data ?? []} receber={r.data ?? []}
      ocupado={decidir.isPending || desfazer.isPending || baixar.isPending || desfazerBaixa.isPending}
      onDecidir={(p, decisao) => decidir.mutateAsync({ p, decisao })} onDesfazerGasto={(p, decisao) => desfazer.mutateAsync({ p, decisao })}
      onBaixar={(d, tipo, valor) => baixar.mutateAsync({ d, tipo, valor })} onDesfazerBaixa={(id) => desfazerBaixa.mutateAsync(id)} />
  );
}
