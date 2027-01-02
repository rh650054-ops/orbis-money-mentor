/* One flavour in the count: big name, how many he took, and how many came back. */
import { Minus, Plus } from "lucide-react";

function Numero({ valor, rotulo, max, onMudar, dourado }: { valor: number | null; rotulo: string; max: number; onMudar: (n: number) => void; dourado?: boolean }) {
  const ir = (n: number) => onMudar(Math.min(max, Math.max(0, n)));
  return (
    <span className="flex items-center h-12 rounded-[14px] overflow-hidden shrink-0" style={{ background: "#0c0c0c", border: `1px solid ${valor != null || dourado ? "rgba(245,184,0,.45)" : "rgba(255,255,255,.16)"}` }}>
      <button type="button" aria-label={`${rotulo}: um a menos`} onClick={() => ir((valor ?? 0) - 1)} className="w-11 h-full flex items-center justify-center active:bg-white/10" style={{ color: "#d8d2c4" }}><Minus className="w-4 h-4" strokeWidth={2.6} /></button>
      <input type="text" inputMode="numeric" pattern="[0-9]*" aria-label={rotulo} value={valor ?? ""} placeholder="?"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => { const t = e.target.value.replace(/\D/g, ""); if (t) ir(parseInt(t, 10)); else ir(0); }}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className="w-12 h-full bg-transparent text-center text-[20px] font-extrabold outline-none tabular-nums placeholder:text-white/30" />
      <button type="button" aria-label={`${rotulo}: um a mais`} onClick={() => ir((valor ?? 0) + 1)} className="w-11 h-full flex items-center justify-center active:bg-white/10" style={{ color: "#F5B800" }}><Plus className="w-4 h-4" strokeWidth={3} /></button>
    </span>
  );
}

export function LinhaSabor({ nome, levou, voltou, pegouMais, onVoltou, onLevou }: {
  nome: string; levou: number; voltou: number | null; pegouMais: boolean; onVoltou: (n: number) => void; onLevou: (n: number) => void;
}) {
  return (
    <li className="py-3" style={{ borderTop: "1px solid rgba(255,255,255,.08)" }}>
      <div className="flex items-center gap-3">
        <span className="flex-1 min-w-0">
          <b className="block text-[16px] font-extrabold leading-tight">{nome}</b>
          <small className="block text-[12.5px] mt-0.5" style={{ color: "#a19b90" }}>
            levou {levou}{voltou != null && <> · <b style={{ color: "#F4F1EA" }}>{voltou === 0 ? "acabou tudo" : `${levou - voltou} ${levou - voltou === 1 ? "saiu" : "saíram"}`}</b></>}
          </small>
        </span>
        <Numero valor={voltou} rotulo={`Voltaram ${nome}`} max={levou} onMudar={onVoltou} />
      </div>
      {pegouMais && (
        <div className="flex items-center gap-3 mt-2.5">
          <small className="flex-1 text-[12.5px]" style={{ color: "#F5B800" }}>Levou no total</small>
          <Numero valor={levou} rotulo={`Levou ${nome}`} max={9999} onMudar={onLevou} dourado />
        </div>
      )}
    </li>
  );
}
