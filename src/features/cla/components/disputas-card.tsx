/* What the clan is competing for, one line each: a tap opens the page. */
import type { LucideIcon } from "lucide-react";
import { ChevronRight, Flag, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { diasPraGuerra, resumoGuerra } from "../lib/guerra";
import { nomeDoMes } from "../lib/liga";
import type { Guerra, LinhaRanking } from "../types";
import { Cartao, CORAL, OURO, SUAVE } from "./pecas";

export type Disputa = { rota: string; icone: LucideIcon; cor?: string; titulo: string; valor: string };

export function disputaDoMes(ranking: LinhaRanking[] | undefined, hoje: string): Disputa | null {
  const eu = ranking?.find((c) => c.meu);
  return eu ? { rota: "/cla/ranking", icone: Trophy, titulo: `Ranking de ${nomeDoMes(hoje)}`, valor: `${eu.posicao}º lugar` } : null;
}

export function disputaDaGuerra(g: Guerra, hoje: string): Disputa | null {
  const { eu } = resumoGuerra(g), n = diasPraGuerra(g, hoje), fim = g.fase === "fim";
  if (!eu) return null; // the war starts at 2 people, like the ranking
  const valor = g.fase === "vivo" ? `${eu.posicao}º ao vivo` : fim ? `${eu.posicao}º lugar` : n === 1 ? "é amanhã" : `faltam ${n} dias`;
  return { rota: "/cla/guerra", icone: Flag, cor: CORAL, titulo: fim ? "Resultado da guerra" : "Guerra de sábado", valor };
}

export function DisputasCard({ itens }: { itens: (Disputa | null)[] }) {
  const navigate = useNavigate();
  const l = itens.filter((x): x is Disputa => !!x);
  if (!l.length) return null;
  return (
    <Cartao style={{ paddingBlock: 0 }}>
      {l.map(({ icone: Icone, ...d }, i) => (
        <button key={d.rota} type="button" onClick={() => navigate(d.rota)} className="w-full min-h-[54px] flex items-center gap-3 text-left" style={i ? { borderTop: "1px solid #22201a" } : undefined}>
          <Icone className="w-5 h-5 shrink-0" style={{ color: d.cor ?? OURO }} />
          <span className="flex-1 min-w-0 truncate text-[15px] font-extrabold">{d.titulo}</span>
          <span className="text-[14px] font-extrabold" style={{ color: d.cor ?? OURO }}>{d.valor}</span>
          <ChevronRight className="w-[18px] h-[18px]" style={{ color: SUAVE }} />
        </button>
      ))}
    </Cartao>
  );
}
