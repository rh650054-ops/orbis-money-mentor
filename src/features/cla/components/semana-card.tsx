/* Top of the clan page: crest, how much the clan sold this week, and the pact day by day. */
import { Check, Crown, Moon } from "lucide-react";
import { bolasDaSemana, type Bola } from "../lib/semana";
import type { Painel } from "../types";
import { Brasao } from "./brasao";
import { Cartao, Etiqueta, OURO, reais, Rotulo, SUAVE } from "./pecas";

const ESTILO: Record<Bola["tipo"], React.CSSProperties> = {
  feito: { background: "linear-gradient(180deg,#ffc63a,#f5b800)", color: "#1a1200" },
  faltou: { background: "#2a0c11", border: "1.6px solid rgba(242,70,90,.7)", color: "#ff7d8c" },
  hoje: { border: `2px solid ${OURO}`, color: OURO },
  folga: { border: "1.6px solid #3a3833", color: "#8f887c" },
  futuro: { border: "1.6px solid #3a3833" },
};
const FALA: Record<Bola["tipo"], string> = { feito: "todos saíram", faltou: "faltou gente", hoje: "hoje", folga: "folga", futuro: "combinado" };

export function SemanaCard({ painel }: { painel: Painel }) {
  const { cla, membros } = painel;
  const capitao = membros.find((m) => m.capitao);
  return (
    <Cartao tom="ouro" style={{ padding: 16 }}>
      <div className="flex items-center gap-3">
        <Brasao brasao={cla.brasao} nivel={cla.nivel} tamanho={66} nome={cla.nome} />
        <div className="flex-1 min-w-0">
          <p className="text-[20px] font-black leading-tight">{cla.nome}</p>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {capitao && <Etiqueta cor={OURO}><Crown className="w-3 h-3" />{capitao.eu ? "Você" : capitao.nome}</Etiqueta>}
            <Etiqueta>{membros.length} de 8</Etiqueta>
          </div>
        </div>
      </div>
      <Rotulo className="mt-4">O clã faturou esta semana</Rotulo>
      <p key={painel.total} className="x1-pop text-[32px] leading-tight font-black tabular-nums tracking-tight" style={{ color: OURO }}>{reais(painel.total)}</p>
      <ul className="flex justify-between mt-3">
        {bolasDaSemana(painel).map((b) => (
          <li key={b.rotulo} className="text-center text-[11.5px] font-bold" style={{ color: SUAVE }} aria-label={`${b.rotulo}: ${FALA[b.tipo]}${b.texto ? `, ${b.texto}` : ""}`}>
            <span className="w-[42px] h-[42px] rounded-full grid place-items-center mb-1 text-[12px] font-black" style={ESTILO[b.tipo]}>
              {b.tipo === "feito" ? <Check className="w-[18px] h-[18px]" strokeWidth={3.2} /> : b.tipo === "folga" ? <Moon className="w-[15px] h-[15px]" /> : b.texto}
            </span>{b.rotulo}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
