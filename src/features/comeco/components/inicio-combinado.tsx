/* Whoever refused the notice (or missed it) finds the deal as the first card of Início. */
import { AlarmClock } from "lucide-react";
import { reais } from "../lib/dias";
import { Fantasma } from "./casca";

export function InicioCombinado({ hora, diaria, onComecar, onMudar }: { hora: number; diaria: number; onComecar: () => void; onMudar: () => void }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black text-[#F4F1EA] px-4" style={{ paddingTop: "calc(env(safe-area-inset-top) + 28px)" }}>
      <p className="orbis-mini">Início</p>
      <h1 className="font-display text-[24px] font-extrabold mt-1.5">Bom dia.</h1>
      <div className="orbis-card-in rounded-[18px] border p-4 mt-4" style={{ background: "linear-gradient(160deg,#1C1608 0%,#111 60%)", borderColor: "rgba(245,184,0,.45)" }}>
        <div className="flex items-center gap-3">
          <span className="flex-none w-11 h-11 rounded-[13px] flex items-center justify-center" style={{ background: "rgba(245,184,0,.14)", border: "1px solid rgba(245,184,0,.4)", color: "#F5B800" }}>
            <AlarmClock size={21} strokeWidth={2.4} />
          </span>
          <div>
            <p className="font-display text-[16px] font-extrabold leading-tight">Hoje é o dia que você marcou.</p>
            <p className="text-[13.5px] mt-1" style={{ color: "#B9B3A6" }}>Você começa às {hora}h. Meta de {reais(diaria)}.</p>
          </div>
        </div>
        <button type="button" onClick={onComecar} className="orbis-cta w-full mt-4" style={{ height: 50 }}>COMEÇAR AGORA</button>
        <Fantasma onClick={onMudar}>mudar o dia</Fantasma>
      </div>
      <p className="mt-6 text-center text-[13px] leading-relaxed" style={{ color: "#A39D90" }}>
        Embaixo continua o Início de hoje.<br />No teste ele fica de fora.
      </p>
    </div>
  );
}
