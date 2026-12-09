/* MÊS BLINDADO — topo da aba Planejar (06/12, modelo aprovado pelo Rick): escudo + rótulo,
   medidor em arco dourado com o % do mês protegido, o valor guardado grande, "de R$ X" e
   quanto falta. O "Entender cálculo" continua (mesma folha, mesmos números). */
import { useEffect, useState } from "react";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { BotaoPrimario, BotaoSecundario, COR, Folha, LinhaValor } from "./ui";

interface Props {
  custo: number;
  protegido: number;
  diasRestantes: number;
  /** muda de valor para abrir a folha do cálculo por fora (VANT Percebeu → "Ver planejamento") */
  pedirCalculo?: number;
  onVerContas: () => void;
  onAjustar: () => void;
}

/** semicircle gauge: track + gold arc, rounded caps */
function Arco({ pct }: { pct: number }) {
  const r = 120, cx = 140, cy = 140, w = 16;
  const comp = Math.PI * r;
  const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  return (
    <svg viewBox="0 0 280 150" className="w-full max-w-[300px] block mx-auto" aria-hidden>
      <defs>
        <linearGradient id="vant-arco" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#8C6A00" /><stop offset=".6" stopColor="#E7B10A" /><stop offset="1" stopColor="#FFD54A" />
        </linearGradient>
      </defs>
      <path d={d} fill="none" stroke="#26231b" strokeWidth={w} strokeLinecap="round" />
      {pct > 0 && (
        <path d={d} fill="none" stroke="url(#vant-arco)" strokeWidth={w} strokeLinecap="round"
          strokeDasharray={`${(comp * Math.min(100, pct)) / 100} ${comp}`}
          style={{ filter: "drop-shadow(0 0 10px rgba(245,184,0,.28))", transition: "stroke-dasharray 700ms cubic-bezier(.2,.8,.2,1)" }} />
      )}
    </svg>
  );
}

export function MesBlindadoHero({ custo, protegido, diasRestantes, pedirCalculo, onVerContas, onAjustar }: Props) {
  const [calculo, setCalculo] = useState(false);
  useEffect(() => { if (pedirCalculo) setCalculo(true); }, [pedirCalculo]);
  const falta = Math.max(0, custo - protegido);
  const pct = custo > 0 ? Math.min(100, (protegido / custo) * 100) : 0;
  const metaDia = falta > 0 ? falta / Math.max(1, diasRestantes) : 0;
  const blindado = falta <= 0.005;

  return (
    <section aria-label="Mês blindado" className="relative isolate flex flex-col items-center text-center pt-2">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-56 -z-10"
        style={{ background: "radial-gradient(60% 70% at 50% 30%, rgba(245,184,0,.09) 0%, rgba(245,184,0,0) 70%)" }} />
      <ShieldCheck className="w-7 h-7" strokeWidth={2.2} style={{ color: COR.ouro }} aria-hidden />
      <p className="text-[11.5px] font-black tracking-[.16em] mt-1" style={{ color: COR.sub }}>MÊS BLINDADO</p>
      <div className="relative w-full mt-2">
        <Arco pct={pct} />
        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center"
          role="img" aria-label={`${Math.round(pct)}% do mês protegido`}>
          <span className="text-[32px] font-black tabular-nums leading-none" style={{ color: blindado ? COR.verde : COR.ouro }}>{Math.round(pct)}%</span>
          <span className="text-[12.5px] mt-1.5" style={{ color: COR.sub }}>do mês protegido</span>
        </div>
      </div>
      <p className="text-[30px] font-black tabular-nums leading-tight mt-4" style={{ color: COR.texto }}>{formatCurrency(protegido)}</p>
      <p className="text-[13px]" style={{ color: COR.sub }}>Guardados de {formatCurrency(custo)}</p>
      <p className="text-[13px] font-bold mt-1.5" style={{ color: blindado ? COR.verde : COR.ouro }}>
        {blindado ? "Seu mês está blindado" : `Faltam ${formatCurrency(falta).replace(/,00$/, "")} para blindar seu mês`}
      </p>
      <button type="button" onClick={() => setCalculo(true)}
        className="min-h-9 px-2 mt-0.5 inline-flex items-center gap-0.5 rounded-[10px] text-[12.5px] font-bold transition-colors active:bg-white/[.05]" style={{ color: COR.mute }}>
        Entender cálculo <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.6} />
      </button>

      <Folha open={calculo} onOpenChange={setCalculo} titulo="Como calculamos sua meta">
        <div className="text-left">
          <LinhaValor rotulo="Custo do mês" valor={formatCurrency(custo)} />
          <LinhaValor rotulo="Já protegido" valor={formatCurrency(protegido)} cor={COR.verde} />
          <LinhaValor rotulo="Falta proteger" valor={formatCurrency(falta)} forte />
          <LinhaValor rotulo="Dias de trabalho restantes" valor={`${diasRestantes} ${diasRestantes === 1 ? "dia" : "dias"}`} />
          <LinhaValor rotulo="Meta média" valor={`${formatCurrency(metaDia)}/dia`} cor={COR.ouro} forte />
        </div>
        <BotaoPrimario onClick={() => { setCalculo(false); onVerContas(); }}>Editar contas do mês</BotaoPrimario>
        <BotaoSecundario onClick={() => { setCalculo(false); onAjustar(); }}>Ajustar planejamento</BotaoSecundario>
      </Folha>
    </section>
  );
}
