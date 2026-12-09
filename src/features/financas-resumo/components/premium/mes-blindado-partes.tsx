/* Mês Blindado · header (shield, streak, %) and the month progress bar.
   05/12 refino: compact — smaller icon, thinner bar, "Guardado X de Y" on one line. */
import { Flame, ShieldCheck } from "lucide-react";
import { COR } from "../pecas";
import type { MesBlindadoResumoProps } from "./mes-blindado-resumo";

export function Cabeca({ p }: { p: MesBlindadoResumoProps }) {
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className="w-7 h-7 rounded-[9px] shrink-0 flex items-center justify-center" style={{ background: "rgba(245,184,0,.12)" }}>
        <ShieldCheck className="w-4 h-4" strokeWidth={2.3} style={{ color: COR.ouro }} />
      </span>
      <h2 className="flex-1 min-w-0 text-[15px] font-black whitespace-nowrap" style={{ color: COR.texto }}>Mês Blindado</h2>
      {p.sequencia > 0 && (
        <span className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-black shrink-0"
          style={{ background: "#2a1205", border: "1px solid rgba(255,122,26,.4)", color: "#ff9d4d" }}>
          <Flame className="w-3 h-3" strokeWidth={2.5} aria-hidden />{p.sequencia}
          <span className="sr-only">{p.sequencia === 1 ? " dia seguido" : " dias seguidos"}</span>
        </span>
      )}
      {p.mes.custo > 0 && <span className="text-[16px] font-black tabular-nums shrink-0" style={{ color: COR.ouro }}>{Math.floor(p.mes.pct)}%</span>}
    </div>
  );
}

export function Progresso({ p, din }: { p: MesBlindadoResumoProps; din: (v: number) => string }) {
  if (p.mes.custo <= 0) return <p className="text-[12.5px] mt-2" style={{ color: COR.sub }}>Sem contas abertas neste mês.</p>;
  return (
    <>
      <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: "#26231b" }}
        role="progressbar" aria-label="Contas do mês protegidas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(p.mes.pct)}>
        <div className="h-full rounded-full" style={{ width: `${p.mes.pct}%`, background: p.mes.blindado ? COR.verde : COR.ouro }} />
      </div>
      <p className="mt-1.5 text-[12px] tabular-nums" style={{ color: COR.mute }}>
        Guardado <b style={{ color: COR.texto }}>{din(p.mes.protegido)}</b> de <b style={{ color: COR.sub }}>{din(p.mes.custo)}</b>
      </p>
    </>
  );
}
