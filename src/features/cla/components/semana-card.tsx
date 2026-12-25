/* Top of the clan page: crest, how much the clan sold this week, and the pact day by day. */
import { Check, ChevronRight, Crown, Minus, Moon, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { bolasDaSemana, segundaDe, semanaDoPacto, type Bola } from "../lib/semana";
import type { Painel } from "../types";
import { Brasao } from "./brasao";
import { Cartao, Etiqueta, OURO, reais, Rotulo, SUAVE } from "./pecas";

const ESTILO: Record<Bola["tipo"], React.CSSProperties> = {
  feito: { background: "linear-gradient(180deg,#ffc63a,#f5b800)", color: "#1a1200" },
  faltou: { background: "#2a0c11", border: "1.6px solid rgba(242,70,90,.7)", color: "#ff7d8c" },
  hoje: { border: `2px solid ${OURO}`, color: OURO },
  folga: { border: "1.6px solid #3a3833", color: "#8f887c" },
  futuro: { border: "1.6px solid #3a3833" },
  vazio: { border: "1.6px dashed #2f2d29", color: "#5a564e" },
  meu: { border: `1.8px dashed ${OURO}`, color: OURO },
  sabado: { border: "1.6px solid #3a3833", color: "#8f887c" },
};
const FALA: Record<Bola["tipo"], string> = { feito: "todos saíram", faltou: "faltou gente", hoje: "hoje", folga: "folga", futuro: "ainda vem", vazio: "sem pacto", meu: "você escolheu", sabado: "soma no mês, fora do pacto" };
const ICONE: Partial<Record<Bola["tipo"], typeof Check>> = { feito: Check, folga: Moon, vazio: Minus, meu: Check };

export function SemanaCard({ painel }: { painel: Painel }) {
  const { cla, membros } = painel;
  const navigate = useNavigate();
  const proxima = semanaDoPacto(painel.hoje) !== segundaDe(painel.hoje);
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
      <button type="button" onClick={() => navigate("/cla/pacto")} className="block w-full text-left active:scale-[.98] transition-transform">
        <span className="flex justify-between mt-3">
          {bolasDaSemana(painel).map((b) => {
            const Icone = b.texto ? undefined : b.tipo === "sabado" ? Plus : ICONE[b.tipo];
            return (
              <span key={b.rotulo} className="text-center text-[11.5px] font-bold" style={{ color: SUAVE }} role="img" aria-label={`${b.rotulo}: ${FALA[b.tipo]}${b.texto ? `, ${b.texto}` : ""}`}>
                <span className="w-[42px] h-[42px] rounded-full grid place-items-center mb-1 text-[12px] font-black" style={ESTILO[b.tipo]}>{Icone ? <Icone className="w-4 h-4" strokeWidth={2.8} /> : b.texto}</span>{b.rotulo}
              </span>
            );
          })}
        </span>
        <span className="flex items-center justify-between min-h-11 mt-2 pt-1 border-t text-[13.5px] font-extrabold" style={{ borderColor: "rgba(245,184,0,.18)", color: OURO }}>{proxima ? "Escolher os dias da semana que vem" : "Escolher meus dias"}<ChevronRight className="w-[18px] h-[18px]" /></span>
      </button>
    </Cartao>
  );
}
