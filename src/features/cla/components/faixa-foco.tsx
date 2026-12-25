/* The clan inside the Foco, in the place of the X1 strip (which wins when there is a duel today).
   Shows the month: total, place, how much to pass the next clan and the league bar. */
import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useClaEstado, useClaGuerra, useClaRanking } from "../api/use-cla";
import { testeLigado } from "../teste/simulador";
import { somarMinhaVenda } from "../lib/ao-vivo";
import { ligaDe, progressoLiga, proximaLiga } from "../lib/liga";
import { Brasao } from "./brasao";
import { FaixaGuerra } from "./faixa-guerra";
import { Barra, CORAL, Etiqueta, OK, OURO, reais } from "./pecas";

export function ClaFaixaFoco({ userId, vendido }: { userId: string | undefined; vendido: number }) {
  const navigate = useNavigate();
  const estado = useClaEstado(userId);
  const cla = estado.data?.cla;
  const ranking = useClaRanking(!!cla && cla.membros >= 2);
  const guerra = useClaGuerra(!!cla).data;
  const teste = testeLigado();
  // how much I had sold when this list was read: the difference is what the server did not count yet
  const base = useRef({ lido: 0, vendido });
  if (base.current.lido !== ranking.dataUpdatedAt) base.current = { lido: ranking.dataUpdatedAt, vendido };
  if (!cla || !ranking.data) return null;
  if (guerra?.fase === "vivo") return <FaixaGuerra guerra={guerra} />;
  const r = somarMinhaVenda(ranking.data, teste ? 0 : vendido - base.current.vendido); // a real sale never enters the test
  const i = r.findIndex((c) => c.meu), eu = r[i], alvo = r[i - 1];
  if (!eu) return null;
  const liga = ligaDe(eu.total), prox = proximaLiga(eu.total);
  return (
    <button type="button" onClick={() => navigate("/cla/ranking")} aria-label={`Clã ${eu.nome}: ${reais(eu.total)} no mês, ${eu.posicao}º lugar. Abrir o ranking`}
      className="mx-auto w-[min(340px,92vw)] rounded-[18px] border px-3 py-2.5 text-left text-white active:scale-[.98] transition-transform"
      style={{ background: "radial-gradient(120% 90% at 50% 0%,#1a1306,#0b0b0d 70%)", borderColor: "rgba(245,184,0,.4)", boxShadow: "0 0 16px rgba(245,184,0,.14)" }}>
      <span className="flex items-center gap-2.5">
        <Brasao brasao={eu.brasao} nivel={eu.nivel} tamanho={46} />
        <span className="flex-1 min-w-0">
          <b key={eu.total} className="x1-pop block text-[19px] leading-tight font-black tabular-nums" style={{ color: OURO }}>{reais(eu.total)}</b>
          <span className="block text-[12.5px] leading-snug mt-0.5 text-[#e9e4d8]">{alvo ? alvo.total > eu.total ? <>Faltam <b style={{ color: CORAL }}>{reais(Math.max(1, Math.ceil(alvo.total - eu.total)))}</b> pra passar {alvo.nome}</> : `Empate com ${alvo.nome}` : <b style={{ color: OK }}>{r.length > 1 ? "Na frente de todos" : "Seu clã no mês"}</b>}</span>
        </span>
        <Etiqueta cor={OURO}>{eu.posicao}º no mês</Etiqueta>
      </span>
      <span className="flex items-center gap-2 mt-2">
        <img src={liga.icone} alt="" className="w-7 h-7 object-contain" />
        <Barra pct={progressoLiga(eu.total)} />
        {prox && <img src={prox.icone} alt="" className="w-7 h-7 object-contain" style={{ filter: "grayscale(1) brightness(.6)" }} />}
      </span>
      <span className="block text-[12px] mt-1" style={{ color: "#a9a294" }}>{teste ? "Clã de teste. A venda daqui é de verdade." : `O clã vendeu ${reais(eu.hoje)} hoje`}</span>
    </button>
  );
}
