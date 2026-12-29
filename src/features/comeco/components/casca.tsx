/* Same black screen, title and button position as the current onboarding acts. */
import type { ReactNode } from "react";
import { Rochas } from "@/shared/onboarding/rochas";

export function Casca({ children, rodape }: { children: ReactNode; rodape?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black text-[#F4F1EA] font-body">
      {/* the drawing is wider than the phone: clipped, or the whole screen slides sideways */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden><Rochas /></div>
      <div className="orbis-card-in relative min-h-full flex flex-col px-8 text-center"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 56px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 28px)" }}>
        <div className="flex-1">{children}</div>
        {rodape && <div className="pt-8">{rodape}</div>}
      </div>
    </div>
  );
}

export function Titulo({ linha, ouro }: { linha: string; ouro: string }) {
  return (
    <h1 className="font-display text-[24px] font-extrabold leading-[1.3] tracking-[-.02em]">
      {linha}<br /><b style={{ color: "#F5B800" }}>{ouro}</b>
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

export function Previa({ titulo, corpo }: { titulo: string; corpo: string }) {
  return (
    <div className="mt-3 flex gap-3 rounded-[20px] p-3.5 text-left" style={{ background: "#26262A" }}>
      <img src="/vant-icon-192.png" alt="" width={40} height={40} className="flex-none rounded-[10px]" style={{ width: 40, height: 40 }} />
      <div className="min-w-0">
        <p className="text-[12px]" style={{ color: "#AAA6A0" }}><b>VANT</b> · agora</p>
        <p className="text-[14.5px] font-bold leading-tight">{titulo}</p>
        <p className="text-[13.5px] leading-snug mt-0.5" style={{ color: "#D4D0C8" }}>{corpo}</p>
      </div>
    </div>
  );
}
