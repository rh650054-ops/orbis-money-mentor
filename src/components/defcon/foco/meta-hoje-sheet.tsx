/* 09/12 (Rick, P0 metas): "Quer outra meta diária hoje?" — value + hours, the hourly goal and the
   blocks calculated on the spot, one confirm. Only today; "Voltar à meta original" undoes it. */
import { useEffect, useState } from "react";
import { Loader2, Minus, Plus, RotateCcw } from "lucide-react";
import { Gaveta } from "@/shared/components/gaveta";
import { brl0, PRESS } from "./foco-tipos";
import { HORAS_MAX, HORAS_MIN, lerValor, metaHojeCalc } from "./meta-hoje";

interface Props {
  aberto: boolean;
  onFechar: () => void;
  metaAtual: number;
  horasAtuais: number;
  personalizada: boolean;
  salvando: boolean;
  onConfirmar: (meta: number, horas: number) => void;
  onRestaurar: () => void;
}

export function MetaHojeSheet(p: Props) {
  const [valor, setValor] = useState("");
  const [horas, setHoras] = useState(p.horasAtuais);
  useEffect(() => {
    if (p.aberto) { setValor(p.metaAtual > 0 ? String(Math.round(p.metaAtual)) : ""); setHoras(p.horasAtuais); }
  }, [p.aberto, p.metaAtual, p.horasAtuais]);
  const v = lerValor(valor);
  const c = metaHojeCalc(v, horas);
  const passo = (d: number) => setHoras((h) => Math.min(HORAS_MAX, Math.max(HORAS_MIN, h + d)));

  return (
    <Gaveta open={p.aberto} onOpenChange={(o) => { if (!o) p.onFechar(); }} titulo="Meta de hoje">
      <div className="px-5 pt-1 space-y-4" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 24px)" }}>
        <div>
          <h3 className="text-[21px] font-black tracking-tight leading-none text-foreground">Meta de hoje</h3>
          <p className="text-[12.5px] mt-1.5" style={{ color: "var(--orbis-fg-3)" }}>Vale só hoje. A meta do mês, a missão e os próximos dias continuam iguais.</p>
        </div>

        <label className="block">
          <span className="orbis-mini">Quanto você quer vender hoje?</span>
          <div className="mt-1.5 h-[56px] rounded-[15px] flex items-center gap-2 px-4" style={{ background: "var(--orbis-surface)", border: "1px solid var(--orbis-line)" }}>
            <span className="text-[16px] font-bold" style={{ color: "var(--orbis-fg-3)" }}>R$</span>
            <input type="text" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="600" aria-label="Quanto você quer vender hoje"
              className="flex-1 min-w-0 bg-transparent outline-none orbis-num text-[24px] font-extrabold text-foreground" autoFocus />
          </div>
        </label>

        <div>
          <span className="orbis-mini">Quantas horas pretende trabalhar?</span>
          <div className="mt-1.5 h-[56px] rounded-[15px] flex items-center justify-between px-2" style={{ background: "var(--orbis-surface)", border: "1px solid var(--orbis-line)" }}>
            <button type="button" onClick={() => passo(-1)} disabled={horas <= HORAS_MIN} aria-label="Menos uma hora" className={`w-11 h-11 rounded-[12px] flex items-center justify-center ${PRESS}`} style={{ background: "rgba(255,255,255,.06)" }}><Minus className="w-4 h-4" /></button>
            <span className="orbis-num text-[22px] font-extrabold text-foreground" aria-live="polite">{horas} h</span>
            <button type="button" onClick={() => passo(1)} disabled={horas >= HORAS_MAX} aria-label="Mais uma hora" className={`w-11 h-11 rounded-[12px] flex items-center justify-center ${PRESS}`} style={{ background: "rgba(255,255,255,.06)" }}><Plus className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5" data-testid="meta-hoje-calculo">
          <div className="rounded-[15px] px-4 py-3" style={{ background: "rgba(245,184,0,.08)", border: "1px solid rgba(245,184,0,.3)" }}>
            <span className="orbis-mini">Meta por hora</span>
            <p className="orbis-num text-[20px] font-extrabold mt-1" style={{ color: "var(--orbis-gold)" }}>{c.ok ? brl0(c.porHora) : "—"}</p>
          </div>
          <div className="rounded-[15px] px-4 py-3" style={{ background: "var(--orbis-surface)", border: "1px solid var(--orbis-line)" }}>
            <span className="orbis-mini">Blocos de trabalho</span>
            <p className="orbis-num text-[20px] font-extrabold mt-1 text-foreground">{c.blocos} de 1h</p>
          </div>
        </div>

        <button type="button" disabled={!c.ok || p.salvando} onClick={() => v && p.onConfirmar(v, c.blocos)}
          className={`w-full h-[54px] rounded-[16px] font-extrabold text-[15px] flex items-center justify-center gap-2 disabled:opacity-50 ${PRESS}`}
          style={{ background: "linear-gradient(180deg,#F2465A,#E5354A)", color: "#fff" }}>
          {p.salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirmar meta de hoje"}
        </button>
        {p.personalizada && (
          <button type="button" disabled={p.salvando} onClick={p.onRestaurar}
            className={`w-full h-[46px] rounded-[14px] font-bold text-[13.5px] flex items-center justify-center gap-2 ${PRESS}`}
            style={{ border: "1px solid var(--orbis-line)", color: "var(--orbis-fg-2)" }}>
            <RotateCcw className="w-4 h-4" /> Voltar à meta original
          </button>
        )}
      </div>
    </Gaveta>
  );
}
