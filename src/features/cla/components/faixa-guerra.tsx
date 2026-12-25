/* The Foco strip on a war Saturday: my clan's total, the place, and the 5 crests on the track. */
import { useNavigate } from "react-router-dom";
import { testeLigado } from "../teste/simulador";
import { janela, resumoGuerra } from "../lib/guerra";
import type { Guerra } from "../types";
import { Brasao } from "./brasao";
import { CORAL, Etiqueta, OK, OURO, reais } from "./pecas";
import "./guerra.css";

export function FaixaGuerra({ guerra }: { guerra: Guerra }) {
  const navigate = useNavigate();
  const { eu, alvo, atras, falta } = resumoGuerra(guerra), j = janela(guerra.clas);
  if (!eu) return null;
  return (
    <button type="button" onClick={() => navigate("/cla/guerra")} aria-label={`Guerra: ${reais(eu.total)}, ${eu.posicao}º lugar. Abrir a corrida`} className="mx-auto w-[min(340px,92vw)] rounded-[18px] border px-3 pt-2.5 pb-2 text-left text-white overflow-hidden active:scale-[.98] transition-transform" style={{ background: "radial-gradient(120% 90% at 50% 0%,#1a1306,#0b0b0d 70%)", borderColor: "rgba(242,70,90,.5)" }}>
      <span className="flex items-center gap-2.5">
        <Brasao brasao={eu.brasao} nivel={eu.nivel} tamanho={46} />
        <span className="flex-1 min-w-0"><b key={eu.total} className="x1-pop block text-[19px] leading-tight font-black tabular-nums" style={{ color: OURO }}>{reais(eu.total)}</b>
          <span className="block text-[12.5px] leading-snug mt-0.5 text-[#e9e4d8]">{alvo ? falta ? <>Faltam <b style={{ color: CORAL }}>{reais(falta)}</b> pra passar {alvo.nome}</> : `Empate com ${alvo.nome}` : <b style={{ color: OK }}>{atras ? `${reais(eu.total - atras.total)} na frente` : "Na frente de todos"}</b>}</span></span>
        <Etiqueta cor={OURO}>{eu.posicao}º na guerra</Etiqueta>
      </span>
      <span className="cla-pista"><u />{[...j].sort((a, z) => Number(a.meu) - Number(z.meu) || a.cla_id.localeCompare(z.cla_id)).map((c) => <i key={c.cla_id} style={{ width: `${88 - j.indexOf(c) * 19}%` }}><span><Brasao brasao={c.brasao} tamanho={c.meu ? 40 : 31} /><b className="text-[11px] leading-tight tabular-nums" style={c.meu ? { color: "#1a1200", background: OURO, borderRadius: 6, padding: "1px 5px" } : { marginTop: 7 }}>{reais(c.total)}</b></span></i>)}</span>
      {testeLigado() && <span className="block text-[12px] mt-1.5" style={{ color: "#a9a294" }}>Clã de teste. A venda daqui é de verdade.</span>}
    </button>
  );
}
