/* E7: the "A receber" card wired to the server (last 60 days). Nothing for an account not released. */
import { getBrazilDateDaysAgo } from "@/shared/lib/date-utils";
import { useBaixarCalote, useCalotesPendentes } from "../api/use-calotes";
import { CalotesPendentes } from "./calotes-pendentes";

export function CalotesPendentesResumo({ liberado }: { liberado: boolean }) {
  const q = useCalotesPendentes(getBrazilDateDaysAgo(60), liberado);
  const { baixar, desfazer } = useBaixarCalote();
  if (!liberado || !q.data) return null;
  return (
    <CalotesPendentes dias={q.data} ocupado={baixar.isPending || desfazer.isPending}
      onBaixar={(d, tipo, valor) => baixar.mutateAsync({ d, tipo, valor })} onDesfazer={(id) => desfazer.mutateAsync(id)} />
  );
}
