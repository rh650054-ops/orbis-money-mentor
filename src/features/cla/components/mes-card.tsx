/* The month in one card, on the clan page: opens the ranking. */
import { ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ligaDe, nomeDoMes } from "../lib/liga";
import type { LinhaRanking } from "../types";
import { CORAL, OURO, reais, Rotulo, SUAVE } from "./pecas";

export function MesCard({ ranking, hoje }: { ranking: LinhaRanking[]; hoje: string }) {
  const navigate = useNavigate();
  const i = ranking.findIndex((c) => c.meu), eu = ranking[i], alvo = ranking[i - 1];
  if (!eu) return null;
  const liga = ligaDe(eu.total);
  return (
    <button type="button" onClick={() => navigate("/cla/ranking")} className="rounded-[20px] border p-3.5 text-left flex items-center gap-3 active:scale-[.98] transition-transform" style={{ borderColor: "rgba(245,184,0,.45)", background: "linear-gradient(160deg,#1f1604,#0e0e10 70%)" }}>
      <img src={liga.icone} alt="" className="w-[52px] h-[52px] object-contain" />
      <span className="flex-1 min-w-0">
        <Rotulo cor={OURO}>Ranking de {nomeDoMes(hoje)}</Rotulo>
        <span className="block text-[17px] font-black mt-0.5">{eu.posicao}º lugar · Liga {liga.nome}</span>
        <span className="block text-[13px] mt-0.5" style={{ color: SUAVE }}>{alvo ? <>Faltam <b style={{ color: CORAL }}>{reais(Math.max(1, Math.ceil(alvo.total - eu.total)))}</b> pra passar {alvo.nome}</> : ranking.length > 1 ? "Na frente de todos" : "Primeiro clã do ranking"}</span>
      </span>
      <ChevronRight className="w-[18px] h-[18px]" style={{ color: "#8f887c" }} />
    </button>
  );
}
