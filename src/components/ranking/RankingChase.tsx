import { LeaderboardEntry } from "@/hooks/useLeaderboard";
import { getTier } from "./tier";
import { useNavigate } from "react-router-dom";
import { Crown, Swords, TrendingUp, Clock, Target } from "lucide-react";
import { LadoDuelo, Stat, Versus } from "./duelo";
import { TEM_X1 } from "@/app/so-web";

interface Props {
  ranking: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  formatCurrency: (v: number) => string;
}

export function RankingChase({ ranking, me, formatCurrency }: Props) {
  const navigate = useNavigate();
  if (!me || !me.posicao_faturamento || ranking.length === 0) return null;
  const myIdx = ranking.findIndex((e) => e.user_id === me.user_id);

  if (myIdx === 0) {
    const tier = getTier(1);
    return (
      <div
        className="rounded-2xl border border-primary/40 p-5 text-center"
        style={{ background: `radial-gradient(130% 80% at 50% 0%, ${tier.glow} 0%, transparent 65%)` }}
      >
        <Crown className="w-8 h-8 mx-auto" style={{ color: tier.color, filter: `drop-shadow(0 0 16px ${tier.glow})` }} />
        <p className="font-black tracking-[0.2em] text-sm mt-2" style={{ color: tier.color }}>VOCÊ É O LÍDER · {tier.label}</p>
        <p className="text-xs text-muted-foreground mt-1">Tem gente vindo atrás — defenda o topo!</p>
        <button
          onClick={() => navigate("/daily-goals")}
          className="mt-3 inline-flex items-center gap-2 bg-primary text-primary-foreground font-black text-sm px-5 py-2.5 rounded-xl active:scale-[0.98] transition-transform"
        >
          <Swords className="w-4 h-4" /> ABRIR VANTAGEM
        </button>
      </div>
    );
  }
  if (myIdx < 0) return null;

  const ahead = ranking[myIdx - 1];
  if (!ahead) return null;
  const myVal = me.faturamento_total_mes || 0;
  const aheadVal = ahead.faturamento_total_mes || 0;
  const gap = Math.max(0, aheadVal - myVal);
  const pct = aheadVal > 0 ? Math.min(100, Math.round((myVal / aheadVal) * 100)) : 0;

  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, lastDay - now.getDate() + 1);
  const daysWorked = Math.max(1, (me as any).dias_trabalhados_mes || 1);
  const pace = myVal / daysWorked;
  const daysToPass = pace > 0 ? Math.ceil(gap / pace) : 999;
  const ritmoText = gap === 0 ? "agora" : daysToPass <= 1 ? "hoje" : `${daysToPass} dias`;
  const ritmoOk = daysToPass <= daysLeft;
  const perDay = Math.ceil(gap / daysLeft);
  const meTier = getTier(me.posicao_faturamento as number);

  return (
    <div
      className="rounded-2xl overflow-hidden border border-[#26262e] p-4"
      style={{ background: `radial-gradient(130% 80% at 50% 12%, ${meTier.color}26 0%, #070707 62%)` }}
    >
      <p className="text-center tracking-[0.3em] text-[11px]" style={{ color: meTier.color }}>PRÓXIMO ALVO · ULTRAPASSAGEM</p>

      <div className="flex items-start justify-center gap-2 mt-5">
        <LadoDuelo entry={me} position={me.posicao_faturamento} tag="VOCÊ" formatCurrency={formatCurrency} />
        <Versus />
        <LadoDuelo entry={ahead} position={myIdx} tag="ALVO" formatCurrency={formatCurrency} />
      </div>

      <div className="text-center mt-4">
        <p className="text-[10px] tracking-[0.3em] text-muted-foreground">FALTAM PARA ULTRAPASSAR</p>
        <p className="text-[34px] leading-tight font-black" style={{ color: meTier.color, textShadow: `0 0 26px ${meTier.glow}` }}>
          {formatCurrency(gap)}
        </p>
      </div>

      <div className="h-2.5 rounded-full bg-[#1a1712] overflow-hidden mt-1.5">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{ width: `${pct}%`, background: meTier.color, boxShadow: `0 0 18px ${meTier.glow}` }}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 mt-4">
        <Stat
          icon={<TrendingUp className={"w-4 h-4 " + (ritmoOk ? "text-emerald-400" : "text-amber-400")} />}
          value={ritmoText}
          label="no seu ritmo"
        />
        <Stat icon={<Target className="w-4 h-4 text-primary" />} value={formatCurrency(perDay)} label="por dia pra passar" />
        <Stat icon={<Clock className="w-4 h-4 text-amber-400" />} value={`${daysLeft}`} label="dias no mês" />
      </div>

      <button
        onClick={() => navigate("/daily-goals")}
        className="mt-4 w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground font-black text-sm py-3 rounded-xl active:scale-[0.98] transition-transform"
      >
        <Swords className="w-4 h-4" /> ATACAR — IR VENDER
      </button>

      {/* Desafiar o ALVO pra um X1 — leva pro /x1 com ele já selecionado (?desafiar=uid). Fora do app do iPhone. */}
      {TEM_X1 && <button
        onClick={() => navigate(`/x1?desafiar=${ahead.user_id}`)}
        className="mt-2 w-full flex items-center justify-center gap-2 bg-amber-500/10 border border-amber-500/40 text-amber-400 font-black text-sm py-3 rounded-xl active:scale-[0.98] transition-transform"
      >
        <Swords className="w-4 h-4" /> Chamar {ahead.nome_usuario || "o alvo"} pra X1
      </button>}
    </div>
  );
}
