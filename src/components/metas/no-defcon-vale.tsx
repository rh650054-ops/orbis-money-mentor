/* 09/12 (Rick, P0 metas): "ao editar o planejamento, deixar claro qual meta será utilizada no DEFCON".
   One line under the planning summary: custom goal today / the mission (with a switch) / this planning. */
import { useMetaDoDia } from "@/hooks/useMetaDoDia";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { formatCurrency } from "@/shared/lib/utils";

export function NoDefconVale({ userId }: { userId: string }) {
  const { meta: m, definirReferencia } = useMetaDoDia(userId, getBrazilDate());
  if (!m) return null;
  const texto = m.origem === "personalizada"
    ? <>Hoje o DEFCON usa a sua <b className="text-foreground">meta personalizada ({formatCurrency(m.meta)})</b>. Amanhã volta a valer esta.</>
    : m.origem === "missao"
      ? <>O DEFCON usa a <b className="text-foreground">meta da missão de lucro ({formatCurrency(m.meta)}/dia)</b>, que você escolheu.</>
      : <>O DEFCON usa <b className="text-foreground">esta meta diária</b>.{m.missao ? " A missão de lucro fica só acompanhando o lucro." : ""}</>;
  return (
    <p className="text-[11.5px] leading-snug text-muted-foreground" data-testid="no-defcon-vale">
      {texto}
      {m.origem === "missao" && (
        <button type="button" disabled={definirReferencia.isPending} onClick={() => definirReferencia.mutate("planejamento")}
          className="ml-1 font-bold underline underline-offset-2 text-foreground">Usar este planejamento</button>
      )}
    </p>
  );
}
