/* The sheet that asks the AI permission: everything that matters fits without scrolling, the two answers have
   the same size and stay at hand, and the full list opens inside the same sheet. */
import { useState } from "react";
import { ArrowLeft, ChevronRight, Sparkles } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/shared/ui/sheet";
import { ResumoIa } from "./resumo-ia";
import { TextoIa } from "./texto-ia";

interface PedidoIaProps { aberta: boolean; titulo: string; ouro: string; sub: string; salvando: boolean; onFechar: () => void; onEscolher: (permitido: boolean) => void }

const BOTAO = "orbis-press h-[52px] rounded-[16px] text-[15px] font-black disabled:opacity-50";

export function PedidoIa({ aberta, titulo, ouro, sub, salvando, onFechar, onEscolher }: PedidoIaProps) {
  const [lista, setLista] = useState(false);
  return (
    <Sheet open={aberta} onOpenChange={(v) => { if (!v) { setLista(false); onFechar(); } }}>
      <SheetContent side="bottom" onOpenAutoFocus={(e) => e.preventDefault()} className="max-h-[94dvh] flex flex-col gap-0 overflow-hidden rounded-t-[26px] border-0 p-0 max-w-lg mx-auto font-body"
        style={{ background: "#0A0A0B", color: "#F4F1EA", borderTop: "1px solid rgba(245,184,0,.45)", boxShadow: "0 -20px 60px -20px rgba(245,184,0,.28)" }}>
        <div aria-hidden className="absolute inset-x-0 top-0 h-44 pointer-events-none" style={{ background: "radial-gradient(70% 100% at 50% 0%, rgba(245,184,0,.20), transparent 75%)" }} />
        <div className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-3">
          <div aria-hidden className="mx-auto h-1 w-10 rounded-full" style={{ background: "#3A362D" }} />
          <div className={lista ? "hidden" : "text-center"}>
            <span aria-hidden className="vant-estoura mx-auto mt-4 w-14 h-14 rounded-full flex items-center justify-center" style={{ color: "#F5B800", background: "radial-gradient(circle at 35% 25%, #4A3808, #1A1305 70%)", border: "1.5px solid rgba(245,184,0,.75)", boxShadow: "0 0 30px rgba(245,184,0,.35)" }}><Sparkles size={26} strokeWidth={2.2} /></span>
            <SheetTitle className="font-display mt-3 text-[25px] font-black leading-[1.15] tracking-[-.03em]" style={{ color: "#F4F1EA" }}>
              {titulo} <span style={{ color: "#F5B800" }}>{ouro}</span>
            </SheetTitle>
            <SheetDescription className="mt-1.5 text-[14px] leading-snug" style={{ color: "#B9B3A6" }}>{sub}</SheetDescription>
            <div className="mt-4"><ResumoIa /></div>
            <button type="button" onClick={() => setLista(true)} className="w-full min-h-[44px] mt-1 inline-flex items-center justify-center gap-1 text-[13.5px] font-extrabold" style={{ color: "#F5B800" }}>
              Ver tudo o que é enviado <ChevronRight size={16} aria-hidden />
            </button>
          </div>
          {lista && (
            <div className="pb-4">
              <button type="button" onClick={() => setLista(false)} className="min-h-[44px] mt-1 inline-flex items-center gap-1.5 text-[14px] font-extrabold" style={{ color: "#F5B800" }}><ArrowLeft size={17} aria-hidden /> Voltar</button>
              <p className="font-display text-[20px] font-black tracking-[-.02em] mb-3">Tudo o que é enviado</p>
              <TextoIa />
            </div>
          )}
        </div>
        <div className="relative grid grid-cols-2 gap-2.5 px-5 pt-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 18px)", background: "#0A0A0B", borderTop: "1px solid rgba(255,255,255,.07)" }}>
          <button type="button" className={BOTAO} disabled={salvando} onClick={() => onEscolher(false)} style={{ background: "#1B1B1D", border: "1px solid rgba(255,255,255,.22)", color: "#F4F1EA" }}>Agora não</button>
          <button type="button" className={BOTAO} disabled={salvando} onClick={() => onEscolher(true)} style={{ background: "linear-gradient(180deg,#FFC63A,#F5B800)", color: "#1A1200" }}>Autorizar</button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
