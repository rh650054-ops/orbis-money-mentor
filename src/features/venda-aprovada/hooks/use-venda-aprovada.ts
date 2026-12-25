/* Joins the Foco's Pix sales with the Pix that landed, and announces the changes:
 *  - a new Pix sale → "Venda anotada" toast (with "Avisar no celular" while the phone has not been
 *    asked for notifications yet: the ask needs a tap);
 *  - a sale approved since the last look → "venda caiu" sound + "Venda aprovada!" toast (+ the
 *    phone's notification when the app is in the background and the vendor allowed it).
 * What was already approved when the screen opened stays quiet (no sound for old news).
 * Nothing is shown on the Foco itself (Rick, 25/12/2026: a list there gets confusing).
 * TEST: with `simularAposMs`, a fake Pix lands for each new sale after that delay, on this phone
 * only, so the whole flow can be tried without waiting for the bank. */
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { vendaAprovada as tocarAprovada } from "@/shared/lib/feedback-venda";
import { formatCurrency } from "@/shared/lib/utils";
import { usePixCaidosQuery } from "../api/use-pix-caidos-query";
import { novasAprovadas, parear, vendasPixDaSessao, type PixCaiu } from "../lib/parear";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const PREFIXO_SIMULADO = "simulado-";

const podePedirNotificacao = () => {
  try { return typeof Notification !== "undefined" && Notification.permission === "default"; } catch { return false; }
};
/** Inside the tap: the phone only asks for notification permission from a gesture. */
function pedirNotificacao() {
  try { if (podePedirNotificacao()) void Notification.requestPermission(); } catch { /* not available */ }
}

function notificar(titulo: string, corpo: string) {
  try {
    if (typeof document === "undefined" || !document.hidden) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    new Notification(titulo, { body: corpo, tag: "venda-aprovada" });
  } catch { /* notifications not available here */ }
}

interface Opcoes { simularAposMs?: number }

export function useVendaAprovada(userId: string | undefined, sessionSales: readonly unknown[], ativo: boolean, opcoes: Opcoes = {}) {
  const { simularAposMs } = opcoes;
  const vendas = useMemo(() => vendasPixDaSessao(sessionSales), [sessionSales]);
  const q = usePixCaidosQuery(userId, ativo);
  const [simulados, setSimulados] = useState<PixCaiu[]>([]);
  const pix = useMemo(() => [...(q.data ?? []), ...simulados], [q.data, simulados]);
  const pares = useMemo(() => parear(vendas, pix), [vendas, pix]);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const vistas = useRef<Set<string> | null>(null);
  const aprovadas = useRef<Set<string> | null>(null);
  useEffect(() => {  // "Venda anotada": once per new Pix sale, never for the ones already there
    if (!ativo) return;
    if (vistas.current === null) { vistas.current = new Set(vendas.map((v) => v.id)); return; }
    for (const v of vendas) if (!vistas.current.has(v.id)) {
      vistas.current.add(v.id);
      toast("Venda anotada", {
        description: `${formatCurrency(v.valor)} no Pix. Te aviso quando cair no banco.`,
        ...(podePedirNotificacao() ? { action: { label: "Avisar no celular", onClick: pedirNotificacao } } : {}),
      });
      if (typeof simularAposMs === "number") {
        timers.current.push(setTimeout(() => setSimulados((s) =>
          [...s, { id: `${PREFIXO_SIMULADO}${v.id}`, valor: v.valor, em: new Date().toISOString() }]), simularAposMs));
      }
    }
  }, [vendas, ativo, simularAposMs]);
  useEffect(() => {  // "Venda aprovada": the sound for each sale approved since the last look
    if (!ativo || !q.isSuccess) return;
    if (aprovadas.current === null) { aprovadas.current = new Set(pares.keys()); return; }
    for (const id of novasAprovadas(aprovadas.current, pares)) {
      aprovadas.current.add(id);
      const v = vendas.find((x) => x.id === id);
      if (!v) continue;
      tocarAprovada(id);
      const simulado = pares.get(id)?.startsWith(PREFIXO_SIMULADO);
      const corpo = `${formatCurrency(v.valor)} da venda das ${hora(v.em)} caiu no banco.${simulado ? " (Pix simulado no teste)" : ""}`;
      toast.success("Venda aprovada!", { description: corpo });
      notificar("Venda aprovada!", corpo);
    }
  }, [pares, vendas, ativo, q.isSuccess]);
}
