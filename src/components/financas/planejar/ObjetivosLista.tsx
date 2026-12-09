/* OBJETIVOS — 06/12 (modelo do Rick): título "◎ OBJETIVOS" em dourado, card escuro com uma
   montanha e bandeira brilhando à direita, botão dourado "Criar meu primeiro objetivo" quando
   não há nenhum; com objetivos, cada um com foto/ícone, %, barra dourada e o ritmo por dia.
   `topo` (27/10): o desafio de lucro ativo, entre o título e os objetivos de juntar. */
import type { ReactNode } from "react";
import { Plus, Target, Trophy } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { Barra, COR, haptic } from "./ui";
import type { ObjetivoVM } from "./tipos";

const reais = (v: number) => formatCurrency(v).replace(/,00$/, "");

/** a gold-lit mountain with a flag on top (decoration only) */
function Montanha({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" className={className} aria-hidden>
      <defs>
        <radialGradient id="vant-mt-brilho" cx=".62" cy=".3" r=".6"><stop offset="0" stopColor="#F5B800" stopOpacity=".38" /><stop offset="1" stopColor="#F5B800" stopOpacity="0" /></radialGradient>
        <linearGradient id="vant-mt-luz" x1="0" x2="1"><stop offset="0" stopColor="#3b3220" /><stop offset=".55" stopColor="#8a6a1c" /><stop offset="1" stopColor="#e9c25a" /></linearGradient>
        <linearGradient id="vant-mt-sombra" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2b2619" /><stop offset="1" stopColor="#0f0e0b" /></linearGradient>
      </defs>
      <ellipse cx="74" cy="36" rx="46" ry="34" fill="url(#vant-mt-brilho)" />
      <path d="M4 96 L40 50 L52 62 L74 26 L116 96 Z" fill="url(#vant-mt-sombra)" />
      <path d="M74 26 L116 96 L84 96 L70 58 Z" fill="url(#vant-mt-luz)" opacity=".85" />
      <path d="M74 26 L66 40 L71 38 L74 44 L78 37 L82 40 Z" fill="#f4e6bf" opacity=".9" />
      <path d="M40 50 L52 62 L46 64 L40 58 L34 62 Z" fill="#cfc2a0" opacity=".35" />
      <line x1="74" y1="26" x2="74" y2="6" stroke="#e6c04f" strokeWidth="1.6" strokeLinecap="round" />
      {/* the flag waves (06/12, Rick); still for people who asked for reduced motion */}
      <style>{`.vant-bandeira{transform-box:fill-box;transform-origin:0% 50%;animation:vant-tremula 2.4s ease-in-out infinite}
        @keyframes vant-tremula{0%,100%{transform:skewY(0deg) scaleX(1)}25%{transform:skewY(-7deg) scaleX(.9)}50%{transform:skewY(3deg) scaleX(1.04)}75%{transform:skewY(-4deg) scaleX(.95)}}
        @media (prefers-reduced-motion: reduce){.vant-bandeira{animation:none}}`}</style>
      <path className="vant-bandeira" d="M74 6 C78 5 82 9 88 9.5 C84 11 79 13 74 15 Z" fill="#F5B800" />
    </svg>
  );
}

export function ObjetivosLista({ objetivos, onAbrir, onCriar, topo }: { objetivos: ObjetivoVM[]; onAbrir: (id: string) => void; onCriar: () => void; topo?: ReactNode }) {
  const vazio = objetivos.length === 0;
  const criar = (
    <button type="button" onClick={() => { haptic(); onCriar(); }}
      className="relative z-10 w-full h-11 rounded-[12px] border flex items-center justify-center gap-2 text-[13.5px] font-extrabold transition-[transform,background-color] duration-100 active:scale-[0.98]"
      style={{ color: COR.ouro, borderColor: "rgba(245,184,0,.55)", background: "linear-gradient(90deg,rgba(245,184,0,.16),rgba(245,184,0,.05))" }}>
      <Plus className="w-4 h-4" strokeWidth={2.8} />{vazio ? "Criar meu primeiro objetivo" : "Criar objetivo"}
    </button>
  );
  return (
    <div className="flex flex-col gap-2">
      {topo}
      <section aria-label="Objetivos" className="relative isolate overflow-hidden rounded-[20px] border px-4 pt-3.5 pb-4"
        style={{ background: "linear-gradient(160deg,#16130b 0%,#0e0e0d 65%)", borderColor: COR.borda }}>
        <Montanha className={`pointer-events-none absolute -z-10 ${vazio ? "right-0 bottom-0 w-[132px]" : "right-2 top-1.5 w-[64px]"}`} />
        <p className={`flex items-center gap-2 text-[12px] font-black tracking-[.16em] ${vazio ? "" : "min-h-[44px] pr-[72px]"}`} style={{ color: COR.texto }}>
          <Target className="w-4 h-4" strokeWidth={2.4} style={{ color: COR.ouro }} aria-hidden /> OBJETIVOS
          {!vazio && <span className="tracking-normal font-bold" style={{ color: COR.mute }}>· {objetivos.filter((o) => !o.concluido).length} ativos</span>}
        </p>
        {vazio ? (
          <div className="mt-3 pr-[96px]">{criar}</div>
        ) : (
          <>
            {topo && <p className="mt-2 text-[11.5px] font-bold uppercase tracking-[.05em]" style={{ color: COR.mute }}>Juntando pra</p>}
            <div className="mt-2 pr-1">
              {objetivos.map((o) => (
                <button key={o.id} type="button" onClick={() => onAbrir(o.id)}
                  className="w-full text-left py-3 border-b transition-colors active:bg-white/[.04]" style={{ borderColor: "rgba(255,255,255,.06)" }}>
                  <span className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-[12px] shrink-0 flex items-center justify-center overflow-hidden"
                      style={{ background: "rgba(245,184,0,.1)", border: "1px solid rgba(245,184,0,.2)" }}>
                      {o.foto ? <img src={o.foto} alt="" className="w-full h-full object-cover" />
                        : o.concluido ? <Trophy className="w-[18px] h-[18px]" style={{ color: COR.verde }} strokeWidth={2.2} />
                        : <Target className="w-[18px] h-[18px]" style={{ color: COR.ouro }} strokeWidth={2.2} />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="text-[15px] font-bold truncate" style={{ color: COR.texto }}>{o.nome}</span>
                        <span className="text-[16px] font-black tabular-nums shrink-0" style={{ color: o.concluido ? COR.verde : COR.ouro }}>{Math.round(o.pct)}%</span>
                      </span>
                      <span className="block mt-1.5"><Barra pct={o.pct} cor={o.concluido ? COR.verde : COR.ouro} altura={5} /></span>
                      <span className="block text-[12px] mt-1 tabular-nums" style={{ color: COR.mute }}>
                        <b style={{ color: COR.texto }}>{reais(o.tem)}</b> de {reais(o.alvo)}
                      </span>
                      <span className="block text-[11.5px] tabular-nums truncate" style={{ color: COR.mute }}>
                        <span>{o.concluido ? "conquistado" : o.porDia > 0 ? `${formatCurrency(o.porDia)}/dia${o.prazoTexto ? ` · ${o.prazoTexto}` : ""}` : `faltam ${formatCurrency(Math.max(0, o.alvo - o.tem))}`}</span>
                      </span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-3">{criar}</div>
          </>
        )}
      </section>
    </div>
  );
}
