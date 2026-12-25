/* The "Competição" row of the Home. With clans switched off everybody sees the row as it always was (`padrao`).
   Who may not create a clan yet sees the same call, with a lock: the page explains how to become a captain. */
import type { ReactNode } from "react";
import { ChevronRight, Lock, Shield } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useClaEstado, useClaGuerra, useClaRanking } from "../api/use-cla";
import { testeLigado } from "../teste/simulador";
import { useClaNovas } from "../api/use-cla-chat";
import { Novas } from "./botao-chat";
import { Brasao } from "./brasao";

function Linha({ icone, titulo, sub, corSub, rotulo, novas = 0, trancada }: { icone: ReactNode; titulo: string; sub: string; corSub?: string; rotulo?: string; novas?: number; trancada?: boolean }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate("/cla")} aria-label={rotulo} className="orbis-press w-full rounded-2xl border px-3.5 py-2.5 flex items-center gap-3 text-left" style={{ borderColor: "rgba(245,184,0,.45)", background: "var(--orbis-surface)" }}>
      {icone}
      <span className="flex-1 min-w-0"><span className="block text-[14.5px] font-bold truncate">{titulo}</span><span className="block text-[12px]" style={{ color: corSub ?? "var(--orbis-fg-2)" }}>{sub}</span></span>
      {novas > 0 && <Novas n={novas} />}
      {trancada ? <Lock className="w-4 h-4 shrink-0" style={{ color: "var(--orbis-fg-3)" }} /> : <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "var(--orbis-fg-3)" }} />}
    </button>
  );
}
const Selo = () => <span className="w-10 h-10 rounded-xl grid place-items-center shrink-0" style={{ background: "linear-gradient(180deg,var(--orbis-gold-light),var(--orbis-gold))", boxShadow: "0 3px 0 var(--orbis-gold-deep)", color: "#1A1200" }}><Shield className="w-[22px] h-[22px]" strokeWidth={2.4} /></span>;

export function ClaLinhaHome({ userId, padrao }: { userId: string | undefined; padrao: ReactNode }) {
  const { data } = useClaEstado(userId);
  const posicao = useClaRanking((data?.cla?.membros ?? 0) >= 2, false).data?.find((c) => c.meu)?.posicao;
  const guerra = useClaGuerra(!!data?.cla).data, naGuerra = guerra?.fase === "vivo" ? guerra.clas.find((c) => c.meu) : undefined;
  const novas = Math.max(0, useClaNovas((data?.cla?.membros ?? 0) >= 2).data ?? 0);
  if (data?.cla) {
    const { nome, brasao, nivel, membros, na_rua } = data.cla;
    const sub = (testeLigado() ? "Teste · " : "") + (naGuerra ? `Guerra ao vivo · ${naGuerra.posicao}º lugar` : membros < 2 ? "Chame mais 1 e o clã já vale" : (na_rua ? `${na_rua} na rua agora` : "Ninguém na rua ainda") + (posicao ? ` · ${posicao}º no mês` : ""));
    return <Linha icone={<Brasao brasao={brasao} nivel={nivel} tamanho={42} />} titulo={nome} sub={sub} corSub={na_rua && membros > 1 ? "var(--orbis-green, #3DD68C)" : undefined} novas={novas} rotulo={`Clã ${nome}. ${sub}${novas ? `. ${novas} no chat` : ""}`} />;
  }
  if (data?.convites.length) return <Linha icone={<Selo />} titulo="Competição" sub={`${data.convites[0]!.por} te chamou pro clã ${data.convites[0]!.nome}`} />;
  if (data) return <Linha icone={<Selo />} titulo="Competição" sub="Crie seu clã e chame seu time" trancada={!data.pode_criar} />;
  return <>{padrao}</>;
}
