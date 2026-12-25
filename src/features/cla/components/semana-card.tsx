/* Top of the clan page: crest, how much the clan sold this week, and the focus of the week in one line. */
import { Check, ChevronRight, Minus, Moon, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useClaPainel } from "../api/use-cla";
import { aindaRepoe, bolasDaSemana, diasTexto, faltasDe, segundaDe, semanaDoFoco, type Bola } from "../lib/semana";
import type { Painel } from "../types";
import { Brasao } from "./brasao";
import { Cartao, CORAL, OURO, reais, SUAVE } from "./pecas";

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
const FALA: Record<Bola["tipo"], string> = { feito: "todos saíram", faltou: "faltou gente", hoje: "hoje", folga: "folga", futuro: "ainda vem", vazio: "nada combinado", meu: "você escolheu", sabado: "soma no mês, fora do foco da semana" };
const ICONE: Partial<Record<Bola["tipo"], typeof Check>> = { feito: Check, folga: Moon, vazio: Minus, meu: Check };

/** The one thing to know about the days, for the week that can still be chosen (the next one from Friday on). */
function useFrase(painel: Painel): { texto: string; cor: string } {
  const semana = semanaDoFoco(painel.hoje), proxima = semana !== segundaDe(painel.hoje);
  const outra = useClaPainel(proxima, semana, false).data;
  const eu = painel.membros.find((m) => m.eu), faltas = eu ? faltasDe(eu, painel) : 0;
  if (eu && faltas && aindaRepoe(eu, painel)) return { texto: `Você faltou ${faltas === 1 ? "1 dia" : `${faltas} dias`}. Um dia extra até sexta repõe`, cor: CORAL };
  const p = proxima ? outra : painel, meus = p?.membros.find((m) => m.eu)?.votou, falta = p?.membros.filter((m) => !m.votou).length ?? 0;
  if (!p || !meus) return { texto: proxima ? "Escolher os dias da semana que vem" : "Escolher meus dias", cor: OURO };
  if (p.membros.length > 1 && falta) return { texto: `${falta === 1 ? "Falta 1 pessoa" : `Faltam ${falta} pessoas`} escolher os dias`, cor: OURO };
  return { texto: `${proxima ? "Semana que vem" : "Foco da semana"}: ${diasTexto(p.membros.length > 1 ? p.dias.flatMap((d, i) => (d.no_pacto ? [i + 1] : [])) : meus) || "nenhum dia"}`, cor: SUAVE };
}

export function SemanaCard({ painel }: { painel: Painel }) {
  const { cla, membros } = painel;
  const navigate = useNavigate();
  const f = useFrase(painel);
  return (
    <Cartao tom="ouro" style={{ padding: 16, paddingBottom: 6 }}>
      <div className="flex items-center gap-3.5">
        <Brasao brasao={cla.brasao} nivel={cla.nivel} tamanho={72} nome={cla.nome} />
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-extrabold leading-tight truncate">{cla.nome} <span className="font-semibold" style={{ color: SUAVE }}>· {membros.length} de 8</span></p>
          <p key={painel.total} className="x1-pop text-[32px] leading-tight font-black tabular-nums tracking-tight" style={{ color: OURO }}>{reais(painel.total)}</p>
          <p className="text-[13px]" style={{ color: SUAVE }}>o clã vendeu esta semana</p>
        </div>
      </div>
      <button type="button" onClick={() => navigate("/cla/foco")} className="block w-full text-left active:scale-[.98] transition-transform">
        <span className="flex justify-between mt-4">
          {bolasDaSemana(painel).map((b) => {
            const Icone = b.texto ? undefined : b.tipo === "sabado" ? Plus : ICONE[b.tipo];
            return (
              <span key={b.rotulo} className="text-center text-[11.5px] font-bold" style={{ color: SUAVE }} role="img" aria-label={`${b.rotulo}: ${FALA[b.tipo]}${b.texto ? `, ${b.texto}` : ""}`}>
                <span className="w-[42px] h-[42px] rounded-full grid place-items-center mb-1 text-[12px] font-black" style={ESTILO[b.tipo]}>{Icone ? <Icone className="w-4 h-4" strokeWidth={2.8} /> : b.texto}</span>{b.rotulo}
              </span>
            );
          })}
        </span>
        <span className="flex items-center justify-between min-h-11 text-[13.5px] font-extrabold" style={{ color: f.cor }}>{f.texto}<ChevronRight className="w-[18px] h-[18px] shrink-0" /></span>
      </button>
    </Cartao>
  );
}
