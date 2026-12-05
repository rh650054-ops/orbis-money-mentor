/* 05/12 (build 46): the quick sales kept on the phone without a connection. On opening the app and
   on every return to it, they are sent (natively, same id: once) and the seller is told plainly
   what happened: still kept on the phone, or waiting for review. Never "registered" before the
   server confirmed it. */
import { useCallback, useEffect, useRef } from "react";
import { toast } from "@/shared/hooks/use-toast";
import { useRefetchOnFocus } from "@/shared/hooks/use-refetch-on-focus";
import { formatCurrency } from "@/shared/lib/utils";
import { quick, type FilaOffline } from "../api/ponte";

/** What to tell the seller about the queue, or null when there is nothing new to say. */
export function avisoDaFila(f: FilaOffline | null, antes: FilaOffline | null): { titulo: string; texto: string } | null {
  if (!f) return null;
  if (f.revisao > 0 && f.revisao !== (antes?.revisao ?? 0)) {
    return { titulo: `${f.revisao} ${f.revisao === 1 ? "venda guardada precisa" : "vendas guardadas precisam"} de revisão`,
      texto: "Passou de 48 h, mudou a sessão ou o horário não bate. Nada foi perdido: fale com o suporte para lançar." };
  }
  if (f.guardadas > 0 && f.guardadas !== (antes?.guardadas ?? 0)) {
    return { titulo: `${f.guardadas} ${f.guardadas === 1 ? "venda guardada" : "vendas guardadas"} no aparelho`,
      texto: `${formatCurrency(f.valorGuardado)} ainda não chegaram ao servidor. Enviam quando a internet voltar e você abrir a VANT.` };
  }
  if (antes && antes.guardadas > 0 && f.guardadas < antes.guardadas && f.revisao === antes.revisao) {
    const n = antes.guardadas - f.guardadas;
    return { titulo: `${n} ${n === 1 ? "venda guardada sincronizada" : "vendas guardadas sincronizadas"}`, texto: "Já contam no seu dia, no estoque e no DEFCON." };
  }
  return null;
}

export function useFilaOffline(conta: string | null) {
  const antes = useRef<FilaOffline | null>(null);
  const conferir = useCallback(async () => {
    if (!conta) return;
    const f = await quick.filaOffline(true);
    const aviso = avisoDaFila(f, antes.current);
    if (f) antes.current = f;
    if (aviso) toast({ title: aviso.titulo, description: aviso.texto });
  }, [conta]);
  useEffect(() => { antes.current = null; void conferir(); }, [conferir]);
  useRefetchOnFocus(() => void conferir(), !!conta, 5_000);
}
