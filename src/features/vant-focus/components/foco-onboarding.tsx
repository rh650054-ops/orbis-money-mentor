/* VANT Focus 2.0 onboarding (Rick, 01/12): shown only while the Screen Time permission was never asked,
   right before Apple's own request. "Ativar VANT Focus" starts that request. */
import { BarChart3, Lock, Zap } from "lucide-react";
import { haptic } from "@/components/financas/planejar/ui";
import { BotaoOuro, FocoTela, OURO } from "./foco-tela";

const BENEFICIOS = [
  { Icone: Lock, texto: "Bloqueio automático de aplicativos" },
  { Icone: BarChart3, texto: "Controle sobre seu tempo e foco" },
  { Icone: Zap, texto: "Uma rotina de trabalho com menos distrações" },
];

export function FocoOnboarding({ aberta, onFechar, onAtivar, ocupado }: { aberta: boolean; onFechar: () => void; onAtivar: () => void; ocupado?: boolean }) {
  return (
    <FocoTela aberta={aberta} onFechar={onFechar} rotulo="Ative o VANT Focus">
      <div className="flex-1 flex flex-col justify-center gap-7 py-6">
        <div className="w-16 h-16 rounded-[20px] grid place-items-center" style={{ background: "rgba(245,184,0,.12)", boxShadow: "0 0 40px rgba(245,184,0,.25)" }}>
          <Lock className="w-8 h-8" style={{ color: OURO }} strokeWidth={2.4} />
        </div>
        <div>
          <h1 className="text-[32px] leading-[1.05] font-black tracking-tight">Ative o<br />VANT <span style={{ color: OURO }}>Focus.</span></h1>
          <p className="mt-3 text-[17px] text-white/70">Bloqueie as distrações. Concentre-se nas vendas.</p>
        </div>
        <ul className="flex flex-col gap-4">
          {BENEFICIOS.map(({ Icone, texto }) => (
            <li key={texto} className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-xl grid place-items-center shrink-0 bg-white/[.05]"><Icone className="w-[18px] h-[18px]" style={{ color: OURO }} /></span>
              <span className="text-[15.5px] font-semibold text-white/90">{texto}</span>
            </li>
          ))}
        </ul>
      </div>
      <BotaoOuro disabled={ocupado} onClick={() => { haptic("sucesso"); onAtivar(); }}>Ativar VANT Focus</BotaoOuro>
      <p className="mt-3 text-center text-[12.5px] text-white/45">O iPhone vai pedir o acesso ao Tempo de Uso. Você pode gerenciar depois em Ajustes &gt; Tempo de Uso.</p>
    </FocoTela>
  );
}
