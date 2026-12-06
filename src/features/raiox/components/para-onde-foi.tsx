/* 3 · Para onde foi — the main section (06/12 redesign, approved mockup). Each category: icon,
   name, amount, share of the month's spending, the teto bar when one is set, a clear "passou do
   teto". Over / near the teto come first; then by amount. Tetos and "ver todas" kept. */
import { useState } from "react";
import { ArrowLeftRight, ChevronDown } from "lucide-react";
import { COR, Folha, haptic } from "@/components/financas/planejar/ui";
import type { CatAnalise } from "@/components/financas/analise/tipos";
import { IconeCategoria } from "@/components/financas/analise/icones";
import type { CategoriaRX } from "../types";
import { ordenarParaOndeFoi, PERTO_DO_TETO, usoTeto } from "../lib/raiox";
import { Linha, inteiro, reais } from "./pecas";

const PRIMEIRAS = 5;
const corUso = (u: number) => (u > 1 ? COR.coral : u >= PERTO_DO_TETO ? COR.ouro : COR.verde);

export function ParaOndeFoi({ cats, refs, onAbrir, onTetos }: {
  cats: CategoriaRX[]; refs: Record<string, CatAnalise>; corrente?: boolean; mesAnt?: string;
  onAbrir: (c: CategoriaRX) => void; onTetos: () => void;
}) {
  const [todas, setTodas] = useState(false);
  const lista = ordenarParaOndeFoi(cats, refs);
  const base = lista.reduce((s, c) => s + c.total, 0);
  if (lista.length === 0) return null;

  const linha = (c: CategoriaRX, fechar = false) => {
    const ref = refs[c.categoria];
    const u = usoTeto(c, ref);
    const parte = base > 0 ? Math.round((c.total / base) * 100) : 0;
    const estado = u == null ? <span style={{ color: COR.mute }}>Sem teto definido</span>
      : u > 1 ? <span style={{ color: COR.coral }}>Passou {inteiro(c.total - (ref?.normal ?? 0))} do teto de {inteiro(ref?.normal ?? 0)}</span>
      : <span className="whitespace-nowrap" style={{ color: corUso(u) }}>{Math.round(u * 100)}% do teto de {inteiro(ref?.normal ?? 0)}</span>;
    return (
      <Linha key={c.categoria} onClick={() => { if (fechar) setTodas(false); onAbrir(c); }} rotulo={`${c.rotulo}, ${reais(c.total)}, ${parte}% dos gastos`}
        icone={<IconeCategoria slug={c.categoria} rotulo={c.rotulo} />}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[14px] font-bold truncate" style={{ color: COR.texto }}>{c.rotulo}</span>
          <span className="text-[14.5px] font-black tabular-nums shrink-0" style={{ color: u != null && u > 1 ? COR.coral : COR.texto }}>{reais(c.total)}</span>
        </span>
        <span className="block mt-0.5 text-[11.5px] font-semibold leading-snug">
          {estado}<span className="tabular-nums whitespace-nowrap" style={{ color: COR.mute }}> · {parte}% dos gastos</span>
        </span>
        {u != null && (
          <span className="block mt-1.5 h-1 rounded-full overflow-hidden" style={{ background: "#26231b" }}>
            <span className="block h-full rounded-full" style={{ width: `${Math.min(100, u * 100)}%`, background: corUso(u) }} />
          </span>
        )}
      </Linha>
    );
  };

  return (
    <section aria-label="Para onde foi">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-[15px] font-black" style={{ color: COR.texto }}>Para onde foi</h2>
        <button type="button" onClick={() => { haptic(); onTetos(); }}
          className="min-h-9 px-2 -mr-2 rounded-[10px] inline-flex items-center gap-1 text-[13px] font-extrabold active:bg-white/[.05]" style={{ color: COR.ouro }}>
          <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden /> Tetos
        </button>
      </div>
      <div className="rounded-[18px] border px-4 py-1" style={{ background: COR.surface, borderColor: COR.borda }}>
        {lista.slice(0, PRIMEIRAS).map((c) => linha(c))}
        {lista.length > PRIMEIRAS && (
          <button type="button" onClick={() => { haptic(); setTodas(true); }}
            className="w-full min-h-11 border-t flex items-center justify-center gap-1 text-[13px] font-extrabold active:opacity-70" style={{ borderColor: "rgba(255,255,255,.06)", color: COR.ouro }}>
            Ver todas as {lista.length} categorias <ChevronDown className="w-4 h-4" aria-hidden />
          </button>
        )}
      </div>
      <Folha open={todas} onOpenChange={setTodas} titulo="Todas as categorias" subtitulo={`${lista.length} categorias · ${inteiro(base)}`} alta>
        <div>{lista.map((c) => linha(c, true))}</div>
      </Folha>
    </section>
  );
}
