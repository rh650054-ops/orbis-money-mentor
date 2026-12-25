/* The pact on the clan page. Always there, also while the captain is alone: the days stay saved and start to
   count when the second person joins. It speaks of the week that can still be voted (the next one from Friday on). */
import { CalendarCheck, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useClaPainel } from "../api/use-cla";
import { diasTexto, segundaDe, semanaDoPacto } from "../lib/semana";
import type { Painel } from "../types";
import { OURO, SUAVE } from "./pecas";

export function PactoCard({ painel }: { painel: Painel }) {
  const navigate = useNavigate();
  const semana = semanaDoPacto(painel.hoje), proxima = semana !== segundaDe(painel.hoje);
  const outra = useClaPainel(proxima, semana, false);
  const p = proxima ? outra.data : painel;
  if (!p) return null;
  const meus = p.membros.find((m) => m.eu)?.votou, falta = p.membros.filter((m) => !m.votou).length;
  const sub = !meus ? "Você ainda não escolheu seus dias"
    : p.membros.length < 2 ? `${diasTexto(meus) || "Nenhum dia"}. Vale quando entrar mais 1`
      : falta ? `${falta === 1 ? "Falta 1 pessoa" : `Faltam ${falta} pessoas`} escolher` : "Todo mundo já escolheu";
  return (
    <button type="button" onClick={() => navigate("/cla/pacto")} className="rounded-[20px] border p-3.5 text-left flex items-center gap-3 active:scale-[.98] transition-transform" style={{ borderColor: !meus || falta ? "rgba(245,184,0,.45)" : "#22201a", background: "#0e0e10" }}>
      <CalendarCheck className="w-6 h-6 shrink-0" style={{ color: OURO }} />
      <span className="flex-1"><b className="block text-[15px] font-extrabold">{proxima ? "Pacto da semana que vem" : "Pacto da semana"}</b><span className="block text-[13px]" style={{ color: SUAVE }}>{sub}</span></span>
      <ChevronRight className="w-[18px] h-[18px]" style={{ color: "#8f887c" }} />
    </button>
  );
}
