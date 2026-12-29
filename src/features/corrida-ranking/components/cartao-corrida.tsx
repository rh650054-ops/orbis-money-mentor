/* The lines of the race ARE the lines of the ranking (LinhaDoRanking): same photo or league shield, colour of
   the league, verified badge and cents. Here they only get the movement and the light. */
import { memo, useMemo, type ReactNode } from "react";
import type { LeaderboardEntry } from "@/hooks/useLeaderboard";
import { LinhaDoRanking } from "@/components/ranking/RankingList";
import type { Tier } from "@/components/ranking/tier";
import { formatCurrency } from "@/shared/lib/utils";

const Linha = memo(LinhaDoRanking);
const semValor = () => "";

interface Pessoa { nome: string | null | undefined; foto: string | null | undefined; total: number; verificado?: boolean | null; visto?: string | null }
const entrada = (id: string, p: Pessoa): LeaderboardEntry => ({
  id, user_id: id, nome_usuario: p.nome ?? null, avatar_url: p.foto ?? null, verificado: !!p.verificado, last_active_at: p.visto ?? null, faturamento_total_mes: p.total,
  mes_referencia: "", dias_trabalhados_mes: 0, constancia_maior_streak: 0, constancia_streak_atual: 0, posicao_faturamento: null, posicao_constancia: null,
});

interface Props { indice: number; lugar: number; pessoa: Pessoa; tier: Tier; d: number; altura: number; /** passed you but did not cross yet: the money would look out of order */ esconde: boolean }

export function CartaoCorrida({ indice, lugar, pessoa, tier, d, altura, esconde }: Props) {
  const linha = useMemo(() => entrada(`p${indice}`, pessoa), [indice, pessoa]);
  // while it crosses behind the person's line it shrinks and fades
  const perto = 1 - Math.min(1, Math.abs(d));
  return (
    <div className="absolute inset-x-2 top-1/2" style={{ transform: `translateY(calc(-50% + ${d * altura}px)) scale(${1 - 0.12 * perto})`, opacity: 1 - 0.75 * perto, willChange: "transform" }}>
      <Linha parada entry={linha} position={lugar} isMe={false} subtitle={tier.label} formatCurrency={esconde ? semValor : formatCurrency} />
    </div>
  );
}

interface DaPessoa { lugar: number; pessoa: Pessoa; tier: Tier; legenda: string; /** 1 going up, -1 going down, 0 still */ sentido: number; correndo: boolean; chegou: boolean; children?: ReactNode }

export function CartaoDaPessoa({ lugar, pessoa, tier, legenda, sentido, correndo, chegou, children }: DaPessoa) {
  return (
    <div className="absolute inset-x-0 top-1/2 z-[3]" style={{ transform: "translateY(-50%) scale(1.05)" }}>
      {/* the light it leaves behind while it runs */}
      <span aria-hidden className="absolute inset-x-3 h-[150px] pointer-events-none transition-opacity duration-500"
        style={{ [sentido >= 0 ? "top" : "bottom"]: "50%", opacity: correndo ? 1 : 0, filter: "blur(10px)", background: `linear-gradient(${sentido >= 0 ? "180deg" : "0deg"}, ${tier.glow}, transparent)` }} />
      <div className={`relative rounded-xl ${chegou && sentido > 0 ? "orbis-victory" : ""}`} style={{ boxShadow: `0 0 34px ${tier.glow}, 0 14px 30px rgba(0,0,0,.7)`, ["--win-color" as string]: tier.glow }}>
        <LinhaDoRanking parada entry={entrada("eu", pessoa)} position={lugar} isMe subtitle={legenda} formatCurrency={formatCurrency} />
        {chegou && <span aria-hidden className="absolute inset-0 rounded-xl pointer-events-none vant-passa" />}
      </div>
      {children}
    </div>
  );
}
