/* The two faces of the "Próximo alvo" card: VOCÊ vs ALVO. Used by the chase (RankingChase) and by the
   card of who has no sale in the month yet (ranking-entrada). */
import type { ReactNode } from "react";
import { Zap } from "lucide-react";
import { presenceInfo } from "@/shared/lib/presence";
import { ClaSelo } from "@/app/so-web";
import type { LeaderboardEntry } from "@/hooks/useLeaderboard";
import { AvatarRanking, BolinhaOnline, EscudoNoCanto, NomeComSelo, Presenca } from "./AvatarRanking";
import { getTier } from "./tier";

const FORA = { color: "#9a9aa2", glow: "rgba(140,140,150,0.25)", label: "", icon: "" };
const COR_TAG = { "VOCÊ": "#2e7d32", ALVO: "#e24b4a" } as const;

export type PessoaDuelo = Pick<LeaderboardEntry, "user_id" | "nome_usuario" | "avatar_url" | "faturamento_total_mes" | "verificado" | "last_active_at">;

/** `position` null = not in the ranking yet: grey, without a league. */
export function LadoDuelo({ entry, position, tag, tamanho = 78, formatCurrency }: {
  entry: PessoaDuelo; position: number | null; tag: keyof typeof COR_TAG; tamanho?: number; formatCurrency: (v: number) => string;
}) {
  const tier = position ? getTier(position) : FORA;
  return (
    <div className="text-center flex-1 min-w-0">
      <div className="relative mx-auto" style={{ width: tamanho }}>
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 text-white text-[9px] font-black px-2 py-0.5 rounded-full tracking-wider whitespace-nowrap" style={{ background: COR_TAG[tag] }}>
          {tag}
        </span>
        <AvatarRanking
          url={entry.avatar_url}
          name={entry.nome_usuario}
          imgClassName="w-full aspect-square rounded-full object-cover border-[3px] block"
          imgStyle={{ borderColor: tier.color, boxShadow: `0 0 30px ${tier.glow}` }}
          icon={tier.icon || getTier(999).icon}
          iconClassName="w-full aspect-square object-contain block"
          iconStyle={{ filter: `drop-shadow(0 0 16px ${tier.glow})` }}
        />
        {tier.icon && <EscudoNoCanto icon={tier.icon} tamanho={tamanho} />}
        <BolinhaOnline online={presenceInfo(entry.last_active_at).online} className="w-4 h-4" style={{ bottom: 2, left: 2, borderColor: "#070707" }} />
      </div>
      <NomeComSelo nome={entry.nome_usuario} verificado={entry.verificado} curto centro className="text-[14px] font-black mt-2 px-1" style={{ color: tier.color }}><ClaSelo userId={entry.user_id} /></NomeComSelo>
      <p className="text-[11px] text-muted-foreground">
        {position ? <>#{position} · <span className="font-black tracking-wider" style={{ color: tier.color }}>{tier.label}</span></> : "ainda fora do ranking"}
      </p>
      <p className="text-white text-[15px] font-black mt-0.5">{formatCurrency(entry.faturamento_total_mes || 0)}</p>
      {/* only the target: you already know where you are */}
      {tag === "ALVO" && <Presenca visto={entry.last_active_at} className="justify-center" />}
    </div>
  );
}

export function Versus() {
  return (
    <div className="text-center w-[54px] shrink-0 pt-6">
      <p className="text-2xl font-black text-white leading-none">VS</p>
      <Zap className="w-5 h-5 text-primary mx-auto mt-1" />
    </div>
  );
}

export function Stat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="bg-[#100f0a] border border-[#241f12] rounded-xl py-2.5 px-1.5 text-center">
      <div className="flex justify-center">{icon}</div>
      <div className="text-white text-sm font-black mt-1 truncate">{value}</div>
      <div className="text-[#6f6a60] text-[10px] leading-tight">{label}</div>
    </div>
  );
}
