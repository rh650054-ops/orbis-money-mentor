/* The stage of the start and of the closing: black, the light and rays of VANT on top, the blocks coming in
   one after the other and the button always at hand (Rick, 29/12/2026: "mais cara da Vant"). */
import type { ReactNode } from "react";
import { Rochas } from "@/shared/onboarding/rochas";

const TOTAL = 3;

/** The three steps of the start: the bolt and how much is left. */
function Caminho({ passo }: { passo: number }) {
  return (
    <div className="flex items-center gap-3 h-7 pr-16" role="img" aria-label={`Passo ${passo} de ${TOTAL}`}>
      <img src="/vant-logo-128.png" alt="" className="vant-respira w-7 h-7 object-contain flex-none" />
      <div className="flex gap-1.5 w-[132px]">
        {Array.from({ length: TOTAL }, (_, i) => (
          <span key={i} className="flex-1 h-[5px] rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,.12)" }}>
            {i < passo && <span className={`block h-full w-full rounded-full ${i === passo - 1 ? "vant-enche" : ""}`} style={{ background: "linear-gradient(90deg,#FFC63A,#F5B800)", boxShadow: "0 0 10px rgba(245,184,0,.8)" }} />}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Casca({ children, rodape, passo }: { children: ReactNode; rodape?: ReactNode; /** 1 to 3 in the questions of the start */ passo?: number }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden bg-black text-[#F4F1EA] font-body">
      {/* the drawing is wider than the phone: clipped, or the whole screen slides sideways */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden>
        <Rochas />
        <span className="vant-eclipse-nasce absolute inset-x-0 top-0 h-[60vh]" style={{ background: "radial-gradient(85% 60% at 50% 0%, rgba(245,184,0,.26), rgba(245,184,0,.06) 48%, transparent 74%)" }} />
        <span className="vant-raios absolute left-1/2 -top-[190px] w-[580px] h-[580px]" style={{ transform: "translateX(-50%)", background: "repeating-conic-gradient(rgba(245,184,0,.10) 0deg 6deg, transparent 6deg 18deg)", maskImage: "radial-gradient(circle, #000 12%, transparent 62%)", WebkitMaskImage: "radial-gradient(circle, #000 12%, transparent 62%)" }} />
      </div>
      <div className="relative mx-auto max-w-md min-h-full flex flex-col px-6 text-center" style={{ paddingTop: `calc(env(safe-area-inset-top) + ${passo ? 14 : 48}px)` }}>
        {passo && <div className="mb-7"><Caminho passo={passo} /></div>}
        <div className="flex-1 orbis-stagger">{children}</div>
        {rodape && (
          <div className="vant-rodape sticky bottom-0 z-[2] -mx-6 px-6 pt-7" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 22px)", background: "linear-gradient(transparent, #000 34%)" }}>{rodape}</div>
        )}
        {!rodape && <div style={{ height: "calc(env(safe-area-inset-bottom) + 28px)" }} />}
      </div>
    </div>
  );
}

export function Titulo({ linha, ouro, junto }: { linha: string; ouro: string; /** both in one line, for the full screens */ junto?: boolean }) {
  return (
    <h1 className="font-display text-[28px] font-black leading-[1.18] tracking-[-.03em]">
      {linha}{junto ? " " : <br />}
      <b className="font-black" style={{ background: "linear-gradient(180deg,#FFE49A,#F5B800 70%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 0 16px rgba(245,184,0,.35))" }}>{ouro}</b>
    </h1>
  );
}

export function Fantasma({ children, onClick, claro }: { children: ReactNode; onClick: () => void; claro?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="w-full min-h-[44px] mt-3 text-[14px] font-semibold"
      style={claro ? { color: "#F4F1EA", textDecoration: "underline", textUnderlineOffset: 5 } : { color: "#A39D90" }}>
      {children}
    </button>
  );
}

/** The gold medal that opens the big moments, with the sparks around it. */
export function Medalha({ children }: { children: ReactNode }) {
  return (
    <div className="relative mx-auto w-[104px] h-[104px]" aria-hidden>
      {[[-6, 16, 0], [100, 6, .7], [106, 74, 1.4], [-10, 82, 2.1]].map(([x, y, espera], i) => (
        <span key={i} className="vant-faisca absolute w-1.5 h-1.5 rounded-full" style={{ left: x, top: y, background: "#FFE49A", boxShadow: "0 0 10px 2px rgba(245,184,0,.8)", animationDelay: `${espera}s` }} />
      ))}
      <div className="vant-estoura w-full h-full rounded-full flex items-center justify-center" style={{ color: "#F5B800", background: "radial-gradient(circle at 35% 25%, #4A3808, #1A1305 70%)", border: "2px solid rgba(245,184,0,.75)", boxShadow: "0 0 44px rgba(245,184,0,.4), inset 0 2px 10px rgba(255,228,154,.35)" }}>
        {children}
      </div>
    </div>
  );
}

export function Previa({ titulo, corpo }: { titulo: string; corpo: string }) {
  return (
    <div className="vant-desce mt-3 flex gap-3 rounded-[20px] p-3.5 text-left" style={{ background: "#26262A", boxShadow: "0 18px 44px rgba(0,0,0,.7)", animationDelay: ".45s" }}>
      <img src="/vant-icon-192.png" alt="" width={40} height={40} className="flex-none rounded-[10px]" style={{ width: 40, height: 40 }} />
      <div className="min-w-0">
        <p className="text-[12px]" style={{ color: "#AAA6A0" }}><b>VANT</b> · agora</p>
        <p className="text-[14.5px] font-bold leading-tight">{titulo}</p>
        <p className="text-[13.5px] leading-snug mt-0.5" style={{ color: "#D4D0C8" }}>{corpo}</p>
      </div>
    </div>
  );
}
