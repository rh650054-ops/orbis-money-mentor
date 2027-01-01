/* Terms of Use and Privacy Policy in VANT's look (Rick, 01/01/2027): the short version on top and each
   section behind one tap. The legal text is all there, word for word: <details> only folds it. */
import type { ReactNode } from "react";
import { ArrowLeft, Check, ChevronDown, type LucideIcon } from "lucide-react";

const OURO = "#F5B800", TEXTO = "#F4F1EA", SUAVE = "#B9B3A6";

export function DocumentoLegal({ titulo, atualizado, icone: Icone, resumo, onVoltar, children }: { titulo: string; atualizado: string; icone: LucideIcon; resumo: readonly string[]; onVoltar: () => void; children: ReactNode }) {
  return (
    <div className="relative min-h-dvh bg-black font-body" style={{ color: TEXTO }}>
      <div aria-hidden className="absolute inset-x-0 top-0 h-72 pointer-events-none" style={{ background: "radial-gradient(80% 90% at 50% 0%, rgba(245,184,0,.20), transparent 72%)" }} />
      <div className="relative max-w-xl mx-auto px-5 pb-12" style={{ paddingTop: "calc(env(safe-area-inset-top) + 14px)" }}>
        <button type="button" onClick={onVoltar} className="min-h-[44px] inline-flex items-center gap-1.5 text-[14px] font-extrabold" style={{ color: OURO }}><ArrowLeft size={17} aria-hidden /> Voltar</button>
        <div className="flex items-center gap-3.5 mt-2">
          <span aria-hidden className="flex-none w-[52px] h-[52px] rounded-[16px] flex items-center justify-center" style={{ background: "rgba(245,184,0,.12)", border: "1px solid rgba(245,184,0,.4)", color: OURO }}><Icone size={25} strokeWidth={2.2} /></span>
          <div>
            <h1 className="font-display text-[24px] font-black leading-tight tracking-[-.03em]">{titulo}</h1>
            <p className="text-[12.5px] mt-0.5" style={{ color: "#8F897C" }}>Última atualização: {atualizado}</p>
          </div>
        </div>
        <div className="mt-5 rounded-[20px] px-4 py-3.5" style={{ background: "linear-gradient(165deg,#241B06,#0E0E10 70%)", border: "1px solid rgba(245,184,0,.5)" }}>
          <p className="text-[11px] font-extrabold uppercase tracking-[.14em]" style={{ color: OURO }}>Em poucas linhas</p>
          <ul className="mt-2 flex flex-col gap-2">
            {resumo.map((r) => <li key={r} className="flex gap-2.5 text-[14px] leading-snug"><Check aria-hidden size={17} strokeWidth={3} className="flex-none mt-[1px]" style={{ color: OURO }} /><span>{r}</span></li>)}
          </ul>
          <p className="mt-2.5 text-[12px]" style={{ color: "#8F897C" }}>O texto completo, que é o que vale, está abaixo. Toque pra abrir cada parte.</p>
        </div>
        <div className="mt-3 flex flex-col gap-2">{children}</div>
      </div>
    </div>
  );
}

export function SecaoLegal({ t, children }: { t: string; children: ReactNode }) {
  return (
    <details className="group rounded-[16px] overflow-hidden" style={{ background: "linear-gradient(170deg,#191919,#0C0C0C)", border: "1px solid rgba(255,255,255,.10)" }}>
      <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center gap-3 min-h-[52px] px-4 py-3">
        <h2 className="flex-1 text-[15px] font-extrabold leading-tight">{t}</h2>
        <ChevronDown aria-hidden size={18} className="flex-none transition-transform duration-200 group-open:rotate-180" style={{ color: OURO }} />
      </summary>
      <div className="px-4 pb-4 text-[13.5px] leading-relaxed space-y-2 [&_strong]:text-[#F4F1EA] [&_a]:text-[#F5B800]" style={{ color: SUAVE }}>{children}</div>
    </details>
  );
}
