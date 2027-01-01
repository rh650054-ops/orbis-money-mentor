/* Raio-X: the question. After "Não tenho conta separada" it shrinks to one line. */
import { ChevronRight, PiggyBank } from "lucide-react";
import { BotaoPrimario, Cartao, COR } from "@/components/financas/planejar/ui";

export function ConviteCofre({ discreto, onEscolher }: { discreto: boolean; onEscolher: () => void }) {
  if (discreto) {
    return (
      <button type="button" onClick={onEscolher} className="self-start min-h-11 px-1 inline-flex items-center gap-1.5 text-[14px] font-bold rounded-[12px] active:bg-white/[.05]" style={{ color: COR.sub }}>
        <PiggyBank className="w-4 h-4" aria-hidden /> Escolher meu cofre <ChevronRight className="w-4 h-4" aria-hidden />
      </button>
    );
  }
  return (
    <Cartao style={{ background: "linear-gradient(170deg,#17130a 0%,#0e0e0d 70%)", borderColor: "rgba(245,184,0,.45)" }}>
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-[13px] shrink-0 flex items-center justify-center" style={{ background: "rgba(245,184,0,.16)" }}><PiggyBank className="w-5 h-5" style={{ color: COR.ouro }} aria-hidden /></span>
        <h2 className="text-[17px] font-black leading-tight" style={{ color: COR.texto }}>Onde você guarda o dinheiro das contas?</h2>
      </div>
      <p className="text-[14px] mt-2.5 mb-3" style={{ color: COR.sub }}>Escolha a conta e a VANT confere o saldo.</p>
      <BotaoPrimario onClick={onEscolher}><PiggyBank className="w-5 h-5" /> Escolher meu cofre</BotaoPrimario>
    </Cartao>
  );
}
