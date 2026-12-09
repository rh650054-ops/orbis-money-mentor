/* 05/12 refino (Rick's reference = the Raio-X look): a compact row card — icon in a dark square,
   title + one short line, value on the right; the explanation opens on a tap. */
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { COR } from "./pecas";

export function LinhaResumo({ rotulo, icone, titulo, sub, valor, corValor = COR.texto, explicacao, children }: {
  rotulo: string; icone: ReactNode; titulo: string; sub: string; valor?: ReactNode; corValor?: string;
  explicacao?: ReactNode; children?: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <section aria-label={rotulo} className="orbis-card-in rounded-[16px] border px-3.5 py-3" style={{ background: COR.cartao, borderColor: COR.borda }}>
      <button type="button" aria-expanded={explicacao ? aberto : undefined} disabled={!explicacao} onClick={() => setAberto((v) => !v)}
        className="w-full flex items-center gap-3 text-left active:opacity-80 disabled:active:opacity-100">
        <span aria-hidden className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center" style={{ background: "#1c1b18", border: `1px solid ${COR.borda}` }}>{icone}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-[13.5px] font-black truncate" style={{ color: COR.texto }}>{titulo}</span>
          <span className="block text-[11.5px] truncate" style={{ color: COR.mute }}>{sub}</span>
        </span>
        {valor != null && <span className="text-[17px] font-black tabular-nums whitespace-nowrap shrink-0" style={{ color: corValor }}>{valor}</span>}
        {explicacao && <ChevronDown aria-hidden className={`w-4 h-4 shrink-0 transition-transform duration-150 ${aberto ? "rotate-180" : ""}`} style={{ color: "#5c5850" }} />}
      </button>
      {aberto && explicacao && <div className="text-[12.5px] rounded-xl px-3 py-2 mt-2.5" style={{ color: COR.sub, background: "#1a1916" }}>{explicacao}</div>}
      {children}
    </section>
  );
}
