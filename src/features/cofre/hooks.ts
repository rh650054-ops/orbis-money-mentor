/* Everything Finanças needs from the vault in one place. Off (no bank, no functions in the database, nobody chose):
   `leitura` is null and the limit is null, so the page computes exactly what it computed before. */
import { useMemo } from "react";
import { statusDoBanco, useBancosQuery } from "@/features/vender";
import { useCaixinhasQuery, useCienteCofre, useCofreQuery, useEscolherCofre, useMarcarCofre } from "./api/use-cofre";
import { lerCofre } from "./lib/cofre";
import { opcoesDoCofre } from "./lib/opcoes";

export function useCofre(userId: string | undefined, comBanco: boolean, escolhendo: boolean) {
  const q = useCofreQuery(userId, comBanco);
  const bancosQ = useBancosQuery(comBanco ? userId : undefined);
  const caixinhasQ = useCaixinhasQuery(userId, comBanco && escolhendo);
  const escolher = useEscolherCofre(userId);
  const marcar = useMarcarCofre(userId);
  const ciente = useCienteCofre(userId);
  const cofre = q.data?.cofre ?? null;
  const desconectado = useMemo(() => {
    const b = bancosQ.data?.bancos.find((x) => x.id === cofre?.conexao);
    return statusDoBanco(b?.status ?? cofre?.status ?? null, b?.last_synced_at ?? cofre?.lido_em ?? null).autorizar;
  }, [bancosQ.data, cofre]);
  const leitura = useMemo(() => lerCofre(cofre, desconectado), [cofre, desconectado]);
  const opcoes = useMemo(() => opcoesDoCofre(bancosQ.data?.bancos ?? [], bancosQ.data?.contas ?? [], caixinhasQ.data ?? []), [bancosQ.data, caixinhasQ.data]);
  return {
    disponivel: comBanco && q.data?.disponivel === true,
    cofre, leitura, desconectado, opcoes, escolher, ciente,
    /** tells the vault about money saved (or a bill paid). 0 = the value was typed looking at the balance: wait for
        nothing. Never blocks or fails the action of the person. */
    avisarMarca: async (valor: number, motivo: "guardou" | "pagou" = "guardou") => {
      if (!leitura) return;
      await marcar.mutateAsync({ valor, motivo }).catch(() => undefined);
    },
  };
}
export type UsoCofre = ReturnType<typeof useCofre>;
