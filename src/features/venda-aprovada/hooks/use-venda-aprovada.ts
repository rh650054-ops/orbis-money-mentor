/* Joins the Foco's Pix sales with the Pix that landed, and announces the changes:
 *  - a new Pix sale → "Venda anotada" toast;
 *  - a sale approved since the last look → plim-plim + "Venda aprovada" toast (+ the phone's
 *    notification when the app is in the background and the vendor allowed it).
 * What was already approved when the screen opened is shown quietly (no sound for old news).
 * "Simular Pix" (test only) lands a fake Pix for the oldest waiting sale, on this phone only. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { vendaAprovada as tocarAprovada } from "@/shared/lib/feedback-venda";
import { formatCurrency } from "@/shared/lib/utils";
import { usePixCaidosQuery } from "../api/use-pix-caidos-query";
import { novasAprovadas, parear, vendasPixDaSessao, type PixCaiu } from "../lib/parear";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function notificar(titulo: string, corpo: string) {
  try {
    if (typeof document === "undefined" || !document.hidden) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    new Notification(titulo, { body: corpo, tag: "venda-aprovada" });
  } catch { /* notifications not available here */ }
}

export function useVendaAprovada(userId: string | undefined, sessionSales: readonly unknown[], ativo: boolean) {
  const vendas = useMemo(() => vendasPixDaSessao(sessionSales), [sessionSales]);
  const q = usePixCaidosQuery(userId, ativo);
  const [simulados, setSimulados] = useState<PixCaiu[]>([]);
  const pix = useMemo(() => [...(q.data ?? []), ...simulados], [q.data, simulados]);
  const pares = useMemo(() => parear(vendas, pix), [vendas, pix]);

  const vistas = useRef<Set<string> | null>(null);
  const aprovadas = useRef<Set<string> | null>(null);
  useEffect(() => {  // "Venda anotada": once per new Pix sale, never for the ones already there
    if (!ativo) return;
    if (vistas.current === null) { vistas.current = new Set(vendas.map((v) => v.id)); return; }
    for (const v of vendas) if (!vistas.current.has(v.id)) {
      vistas.current.add(v.id);
      toast("Venda anotada", { description: `${formatCurrency(v.valor)} no Pix. Te aviso quando cair no banco.` });
    }
  }, [vendas, ativo]);
  useEffect(() => {  // "Venda aprovada": plim-plim for each sale approved since the last look
    if (!ativo || !q.isSuccess) return;
    if (aprovadas.current === null) { aprovadas.current = new Set(pares.keys()); return; }
    for (const id of novasAprovadas(aprovadas.current, pares)) {
      aprovadas.current.add(id);
      const v = vendas.find((x) => x.id === id);
      if (!v) continue;
      tocarAprovada(id);
      const corpo = `${formatCurrency(v.valor)} da venda das ${hora(v.em)} caiu no banco.`;
      toast.success("Venda aprovada!", { description: corpo });
      notificar("Venda aprovada!", corpo);
    }
  }, [pares, vendas, ativo, q.isSuccess]);

  const simular = useCallback(() => {
    const espera = vendas.find((v) => !pares.has(v.id));
    if (espera) setSimulados((s) => [...s, { id: `simulado-${espera.id}`, valor: espera.valor, em: new Date().toISOString() }]);
  }, [vendas, pares]);

  const lista = vendas.map((v) => ({ ...v, aprovada: pares.has(v.id) }));
  return { lista, carregando: q.isLoading, erro: q.isError, simular };
}
