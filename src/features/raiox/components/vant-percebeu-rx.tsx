/* 4 · VANT Percebeu (06/12 redesign): one compact gold card — automatic diagnosis, a short
   personal line, "Ver análise". With a teto it speaks of the teto (what is left / how much it
   passed); without one, of the usual pace. Same alerts as before (alertasValidos). */
import { ChevronRight, Sparkles } from "lucide-react";
import { COR, haptic } from "@/components/financas/planejar/ui";
import type { Alerta } from "@/components/financas/analise/tipos";
import { reais } from "./pecas";

export function mensagemPercebeu(a: Alerta, corrente: boolean, teto?: number): { titulo: string; texto: string } {
  const nome = a.rotulo.toLowerCase();
  if (teto != null && teto > 0) {
    if (a.total > teto) return { titulo: `${a.rotulo} passou do teto`, texto: `Passou ${reais(a.total - teto)} do teto mensal de ${reais(teto)}.` };
    return { titulo: `Atenção a ${nome}`, texto: `Você ainda tem ${reais(teto - a.total)} disponíveis dentro do teto mensal dessa categoria.` };
  }
  return { titulo: `${a.rotulo} acima do seu normal`, texto: `${reais(a.total)} ${corrente ? "até hoje" : "no mês"}, quando o esperado era ${reais(a.esperado)}.` };
}

export function VantPercebeuRX({ alertas, corrente, tetoDe, onVer }: {
  alertas: Alerta[]; corrente: boolean; tetoDe: (slug: string) => number | undefined; onVer: (slug: string) => void;
}) {
  if (alertas.length === 0) return null;
  return (
    <section aria-label="Vant percebeu" className="rounded-[18px] border px-4 py-3.5"
      style={{ background: "linear-gradient(170deg,#1a1405 0%,#121211 75%)", borderColor: "rgba(245,184,0,.32)" }}>
      <p className="flex items-center gap-1.5 text-[11px] font-black tracking-[.12em]" style={{ color: COR.ouro }}>
        <Sparkles className="w-3.5 h-3.5" aria-hidden /> VANT PERCEBEU
      </p>
      {alertas.map((a, i) => {
        const m = mensagemPercebeu(a, corrente, tetoDe(a.categoria));
        return (
          <div key={a.categoria} className={i > 0 ? "mt-3 pt-3 border-t" : "mt-2"} style={{ borderColor: "rgba(255,255,255,.06)" }}>
            <p className="text-[14px] font-black leading-snug" style={{ color: COR.texto }}>{m.titulo}</p>
            <p className="text-[12.5px] mt-0.5 leading-snug" style={{ color: COR.sub }}>{m.texto}</p>
            <button type="button" onClick={() => { haptic(); onVer(a.categoria); }}
              className="mt-1.5 -ml-1 min-h-9 px-1 rounded-[8px] inline-flex items-center gap-0.5 text-[12.5px] font-extrabold active:bg-white/[.05]" style={{ color: COR.ouro }}>
              Ver análise <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.6} aria-hidden />
            </button>
          </div>
        );
      })}
    </section>
  );
}
