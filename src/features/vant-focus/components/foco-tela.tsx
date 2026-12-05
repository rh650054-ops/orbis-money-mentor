/* VANT Focus 2.0 (Rick, 01/12): the full-screen stage of the onboarding and the access request.
   Deep black, a soft gold light from the top, safe areas respected, a close button always there. */
import type { ReactNode } from "react";
import { X } from "lucide-react";

export const OURO = "#F5B800";

export function FocoTela({ aberta, onFechar, rotulo, children }: { aberta: boolean; onFechar: () => void; rotulo: string; children: ReactNode }) {
  if (!aberta) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label={rotulo}
      className="fixed inset-0 z-[70] flex flex-col overflow-y-auto animate-in fade-in duration-300"
      style={{ background: "radial-gradient(120% 60% at 50% 0%, rgba(245,184,0,.16), transparent 60%), #050506", color: "#F4F4F4" }}>
      <div className="flex justify-end px-4 pt-[calc(env(safe-area-inset-top)+10px)]">
        <button type="button" onClick={onFechar} aria-label="Fechar"
          className="w-10 h-10 grid place-items-center rounded-full bg-white/[.06] active:scale-95 transition-transform">
          <X className="w-5 h-5 text-white/70" />
        </button>
      </div>
      <div className="flex-1 flex flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] max-w-md w-full mx-auto">{children}</div>
    </div>
  );
}

/** The gold call to action. */
export function BotaoOuro({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="w-full h-14 rounded-2xl text-[16px] font-black tracking-tight active:scale-[.98] transition-transform disabled:opacity-40"
      style={{ background: `linear-gradient(180deg, #FFCB2E, ${OURO})`, color: "#141005", boxShadow: "0 10px 32px -10px rgba(245,184,0,.55)" }}>
      {children}
    </button>
  );
}
