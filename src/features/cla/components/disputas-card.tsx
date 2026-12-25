/* What the clan is competing for, one line each: a tap opens the page. */
import type { LucideIcon } from "lucide-react";
import { ChevronRight, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { nomeDoMes } from "../lib/liga";
import type { LinhaRanking } from "../types";
import { Cartao, OURO, SUAVE } from "./pecas";

export type Disputa = { rota: string; icone: LucideIcon; cor?: string; titulo: string; valor: string };

export function disputaDoMes(ranking: LinhaRanking[] | undefined, hoje: string): Disputa | null {
  const eu = ranking?.find((c) => c.meu);
  return eu ? { rota: "/cla/ranking", icone: Trophy, titulo: `Ranking de ${nomeDoMes(hoje)}`, valor: `${eu.posicao}º lugar` } : null;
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
