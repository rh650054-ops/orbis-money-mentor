/* 3 · Para onde foi — the main section (06/12 redesign, approved mockup). Each category: icon,
   name, amount, share of the month's spending, the teto bar when one is set, a clear "passou do
   teto". Over / near the teto come first; then by amount. Tetos and "ver todas" kept. */
import { useState } from "react";
import { ArrowLeftRight, ChevronDown } from "lucide-react";
import { COR, Folha, haptic } from "@/components/financas/planejar/ui";
import type { CatAnalise } from "@/components/financas/analise/tipos";
import { iconeDaCategoria } from "@/components/financas/analise/icones";
import type { CategoriaRX } from "../types";
import { ordenarParaOndeFoi, PERTO_DO_TETO, usoTeto } from "../lib/raiox";
import { Linha, inteiro, reais } from "./pecas";

const PRIMEIRAS = 5;
const corUso = (u: number) => (u > 1 ? COR.coral : u >= PERTO_DO_TETO ? COR.ouro : COR.verde);
// 06/12 premium pass: the share bar on top of the card — the 5 biggest in gold tones, the rest in grey
const TONS = ["#F5B800", "#D9A100", "#B38600", "#8C6A00", "#6b5410"];

/** icon in a tile tinted by the teto state (over = coral, near = gold, else a soft gold) */
function Icone({ slug, rotulo, u }: { slug: string; rotulo: string; u: number | null }) {
  const I = iconeDaCategoria(slug, rotulo);
  const cor = u != null && u > 1 ? COR.coral : u != null && u >= PERTO_DO_TETO ? COR.ouro : "#e6cf8a";
  const fundo = u != null && u > 1 ? "rgba(255,107,94,.12)" : "rgba(245,184,0,.09)";
  return (
    <span aria-hidden className="w-10 h-10 shrink-0 rounded-[12px] flex items-center justify-center" style={{ background: fundo, border: `1px solid ${u != null && u > 1 ? "rgba(255,107,94,.3)" : "rgba(245,184,0,.18)"}` }}>
      <I className="w-[18px] h-[18px]" strokeWidth={2} style={{ color: cor }} />
    </span>
  );
}

function Fatias({ lista, base }: { lista: CategoriaRX[]; base: number }) {
  if (base <= 0) return null;
  const top = [...lista].sort((a, b) => b.total - a.total).slice(0, 5);
  const resto = base - top.reduce((s, c) => s + c.total, 0);
  return (
    <div className="pt-3.5 pb-2">
      <div className="flex h-2 rounded-full overflow-hidden gap-[2px]" role="img"
        aria-label={`Divisão dos gastos: ${top.map((c) => `${c.rotulo} ${Math.round((c.total / base) * 100)}%`).join(", ")}`}>
        {top.map((c, i) => <span key={c.categoria} style={{ width: `${(c.total / base) * 100}%`, background: TONS[i] }} />)}
        {resto > 0 && <span style={{ width: `${(resto / base) * 100}%`, background: "#3a372f" }} />}
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] font-semibold" style={{ color: COR.mute }}>
        {top.slice(0, 3).map((c, i) => (
          <span key={c.categoria} className="inline-flex items-center gap-1 min-w-0">
            <span aria-hidden className="w-1.5 h-1.5 rounded-full" style={{ background: TONS[i] }} />
            <span className="truncate max-w-[120px]">{c.rotulo}</span> {Math.round((c.total / base) * 100)}%
          </span>
        ))}
      </p>
    </div>
  );
}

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
        icone={<Icone slug={c.categoria} rotulo={c.rotulo} u={u} />}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[14px] font-bold truncate" style={{ color: COR.texto }}>{c.rotulo}</span>
          <span className="text-[15.5px] font-black tabular-nums shrink-0" style={{ color: u != null && u > 1 ? COR.coral : COR.texto }}>{reais(c.total)}</span>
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
      <div className="flex items-center justify-between gap-2 mb-2.5 pt-1">
        <h2 className="text-[17px] font-black" style={{ color: COR.texto }}>Para onde foi</h2>
        <button type="button" onClick={() => { haptic(); onTetos(); }}
          className="min-h-9 px-2 -mr-2 rounded-[10px] inline-flex items-center gap-1 text-[13px] font-extrabold active:bg-white/[.05]" style={{ color: COR.ouro }}>
          <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden /> Tetos
        </button>
      </div>
      <div className="rounded-[20px] border px-4 pb-1" style={{ background: "linear-gradient(170deg,#141310 0%,#0f0f0e 60%)", borderColor: COR.borda }}>
        <Fatias lista={lista} base={base} />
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
