/* The Saturday war in one card, on the clan page: opens the race. */
import { ChevronRight, Flag } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { diasPraGuerra, resumoGuerra } from "../lib/guerra";
import type { Guerra } from "../types";
import { CORAL, OK, OURO, reais, Rotulo, SUAVE } from "./pecas";
import "./guerra.css";

export function GuerraCard({ guerra, hoje }: { guerra: Guerra; hoje: string }) {
  const navigate = useNavigate();
  const { eu, alvo, falta } = resumoGuerra(guerra), vivo = guerra.fase === "vivo", n = diasPraGuerra(guerra, hoje);
  const titulo = !eu ? "Com 2 pessoas, seu clã entra" : vivo || guerra.fase === "fim" ? `${eu.posicao}º de ${guerra.clas.length} · ${reais(eu.total)}` : guerra.fase === "vespera" ? "É amanhã" : `Faltam ${n} dias`;
  return (
    <button type="button" onClick={() => navigate("/cla/guerra")} className="rounded-[20px] border p-3.5 text-left flex items-center gap-3 active:scale-[.98] transition-transform" style={{ borderColor: "rgba(242,70,90,.5)", background: "linear-gradient(160deg,#2a0c11,#0e0e10 70%)" }}>
      <span className="w-[46px] h-[46px] rounded-[14px] grid place-items-center shrink-0" style={{ background: "linear-gradient(180deg,#ff5a6e,#c8172f)" }}><Flag className="w-6 h-6 text-white" /></span>
      <span className="flex-1 min-w-0">
        <Rotulo cor={CORAL}><span className="inline-flex items-center gap-1.5">{vivo && <i className="cla-vivo" />}{vivo ? "Guerra ao vivo" : guerra.fase === "fim" ? "Resultado da guerra" : "Guerra de sábado"}</span></Rotulo>
        <span className="block text-[17px] font-black mt-0.5">{titulo}</span>
        <span className="block text-[13px]" style={{ color: SUAVE }}>{vivo && alvo ? <>Faltam <b style={{ color: CORAL }}>{reais(Math.max(1, falta))}</b> pra passar {alvo.nome}</> : vivo && eu ? <b style={{ color: OK }}>Na frente de todos</b> : guerra.fase === "fim" ? <>Venceu: <b style={{ color: OURO }}>{guerra.clas[0]?.nome}</b></> : `${guerra.clas.length} clãs. Vence o maior total vendido no dia`}</span>
      </span>
      <ChevronRight className="w-[18px] h-[18px]" style={{ color: "#8f887c" }} />
    </button>
  );
}
