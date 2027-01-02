import { useEffect, useMemo, useRef, useState } from "react";
import { formatCurrency } from "@/shared/lib/utils";

/**
 * Discreet "undo last sale" (Rick, 04/12): a small pill for the newest sale of the session, for a few
 * seconds after it is registered. No popup, nothing blocks the next tap. It undoes exactly that sale
 * (by its id), only once: the pill disappears on tap and the delete path itself ignores a repeat.
 * The server keeps the sale in defcon_vendas_desfeitas (audit, restorable); a bank entry is never
 * touched.
 */
export interface VendaLinha { id?: string | null; amount?: number | string | null; method?: string | null; created_at?: string | null; late?: boolean | null; forma_aberta?: boolean | null }

const JANELA_MS = 8000;

export function ultimaVendaDesfazivel(vendas: VendaLinha[], agora: number, janelaMs = JANELA_MS): VendaLinha | null {
  let ultima: VendaLinha | null = null;
  for (const v of vendas) {
    if (!v?.id || v.late || v.method === "gorjeta") continue;
    if (!ultima || new Date(v.created_at || 0).getTime() > new Date(ultima.created_at || 0).getTime()) ultima = v;
  }
  if (!ultima) return null;
  return agora - new Date(ultima.created_at || 0).getTime() <= janelaMs ? ultima : null;
}

export function DesfazerUltimaVenda({ vendas, onDesfazer, escondido }: { vendas: VendaLinha[]; onDesfazer: (v: VendaLinha) => void; escondido?: boolean }) {
  const [agora, setAgora] = useState(() => Date.now());
  const feitas = useRef(new Set<string>());
  const [toques, setToques] = useState(0);
  const alvo = useMemo(() => {
    void toques; // a tap re-evaluates the target
    const v = ultimaVendaDesfazivel(vendas, agora);
    return v && !feitas.current.has(String(v.id)) ? v : null;
  }, [vendas, agora, toques]);

  useEffect(() => {
    if (!alvo) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [alvo]);
  useEffect(() => { setAgora(Date.now()); }, [vendas]);

  if (!alvo || escondido) return null;
  const metodo = alvo.forma_aberta ? "Vant Quick" : alvo.method === "pix" ? "Pix" : alvo.method === "cartao" ? "cartão" : "dinheiro";
  return (
    <div className="fixed inset-x-0 z-[60] flex justify-center pointer-events-none" style={{ bottom: "calc(env(safe-area-inset-bottom) + 96px)" }}>
      <button
        type="button"
        aria-label={`Desfazer a última venda de ${formatCurrency(Number(alvo.amount) || 0)} no ${metodo}`}
        onClick={() => { feitas.current.add(String(alvo.id)); setToques((n) => n + 1); onDesfazer(alvo); }}
        className="pointer-events-auto h-8 px-3 rounded-full text-[12px] font-semibold bg-card/95 border border-border text-muted-foreground"
      >
        ↶ Desfazer {formatCurrency(Number(alvo.amount) || 0)} · {metodo}
      </button>
    </div>
  );
}
