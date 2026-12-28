import { LeaderboardEntry } from "@/hooks/useLeaderboard";
import { getTier } from "./tier";
import { presenceInfo } from "@/shared/lib/presence";
import { AvatarRanking, NomeComSelo } from "./AvatarRanking";
import { Crown, Swords } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { ClaSelo, TEM_X1 } from "@/app/so-web";
import { ALVO_IOS } from "@/shared/lib/alvo";

type Variant = "mensal" | "semanal" | "premium";

interface Props {
  top1?: LeaderboardEntry;
  top2?: LeaderboardEntry;
  top3?: LeaderboardEntry;
  formatCurrency: (v: number) => string;
  onOpenProfile: (uid: string) => void;
  /** 29/10 (Desafio Avante): "+R$ 500" / "+R$ 50" on the champion's pedestal */
  premio?: string | null;
  /** 02/11: user_id of who takes the prize (best-placed verified). The pill goes on that pedestal. */
  premioPara?: string | null;
  /** header line under the label, e.g. "R$ 500 pro 1º · fecha em 27 dias" */
  subtitulo?: React.ReactNode;
  variant?: Variant;
}

// Liga Semanal = AMBIENTE verde (fundo + badge). As medalhas continuam ouro/prata/bronze:
// o top1 ganha ESMERALDA no lugar do ouro; top2/top3 mantêm prata/bronze. A base do pódio
// usa a MESMA cor do círculo (medalha) de cada posição.
const EMERALD = "#38BDF8"; // semanal: azul elétrico do Desafio da Semana (30/10)
const EMERALD_GLOW = "rgba(56,189,248,0.55)";

function PodAvatar({ url, name, size, color, glow, icon, online }: { url: string | null; name: string | null; size: number; color: string; glow: string; icon: string; online: boolean }) {
  const dot = Math.max(12, Math.round(size * 0.22));
  const inset = Math.round(size * 0.06);
  // Sem foto (ou foto que falhou) -> escudo da liga
  const img = (
    <AvatarRanking
      url={url}
      name={name}
      imgClassName="rounded-full object-cover border-[3px] block"
      imgStyle={{ width: size, height: size, borderColor: color, boxShadow: `0 0 ${Math.round(size * 0.5)}px ${glow}` }}
      icon={icon}
      iconClassName="object-contain block"
      iconStyle={{ width: size * 1.12, height: size * 1.12, filter: `drop-shadow(0 0 ${Math.round(size * 0.3)}px ${glow})` }}
    />
  );
  return (
    <div className="relative inline-block">
      {img}
      {/* Bolinha: verde = no DEFCON agora, cinza = offline (igual nas redes sociais). */}
      <span
        className="absolute rounded-full border-2"
        style={{ width: dot, height: dot, bottom: inset, right: inset, borderColor: "#0a0a0d", background: online ? "#22c55e" : "#6b7280" }}
      />
    </div>
  );
}

function Col({ entry, position, avatarSize, barHeight, champion, green, formatCurrency, onOpenProfile, premio }: {
  entry?: LeaderboardEntry; position: number; avatarSize: number; barHeight: number; champion?: boolean; green?: boolean; premio?: string | null;
  formatCurrency: (v: number) => string; onOpenProfile: (uid: string) => void;
}) {
  if (!entry) return <div className="flex-1" />;
  const tier = getTier(position);
  const online = presenceInfo(entry.last_active_at).online;
  const medal = position === 2 ? "🥈" : position === 3 ? "🥉" : "";

  // Borda do avatar: no verde o top1 vira esmeralda; top2/top3 mantêm prata/bronze (tier).
  const avatarColor = green && position === 1 ? EMERALD : tier.color;
  const avatarGlow = green && position === 1 ? EMERALD_GLOW : tier.glow;
  // Base do pódio = MESMA cor do círculo/medalha (top1 esmeralda, top2 prata, top3 bronze).
  const baseColor = avatarColor;
  const baseGlow = avatarGlow;

  return (
    <div className="flex-1 text-center min-w-0">
      {champion ? (
        // Coroa SEMPRE dourada (assinatura da Vant); só o glow acompanha o ambiente.
        <Crown className="w-8 h-8 mx-auto mb-1 orbis-float" style={{ color: "#F5D77A", filter: `drop-shadow(0 0 14px ${avatarGlow})` }} />
      ) : (
        <div className="text-[20px] leading-none mb-1" style={{ filter: `drop-shadow(0 0 8px ${tier.glow})` }}>{medal}</div>
      )}
      <button onClick={() => onOpenProfile(entry.user_id)} className="block w-full active:scale-[0.97] transition-transform">
        <div className="flex items-center justify-center" style={{ height: avatarSize * 1.12 }}>
          <PodAvatar url={entry.avatar_url} name={entry.nome_usuario} size={avatarSize} color={avatarColor} glow={avatarGlow} icon={tier.icon} online={online} />
        </div>
        <NomeComSelo nome={entry.nome_usuario} verificado={entry.verificado} curto centro seloSize={13}
          className="text-[13px] font-black mt-2 px-0.5" style={{ color: avatarColor }}><ClaSelo userId={entry.user_id} tamanho={17} /></NomeComSelo>
        <p className="text-white text-[14px] font-black">{formatCurrency(entry.faturamento_total_mes || 0)}</p>
        <p className="text-[10px] font-black tracking-wider" style={{ color: avatarColor }}>{tier.label}</p>
      </button>
      <DesafiarPodio uid={entry.user_id} champion={champion} />
      <div
        className="mt-2 rounded-t-xl flex items-center justify-center font-black relative overflow-hidden orbis-rise"
        style={{
          height: barHeight,
          fontSize: champion ? 30 : 22,
          color: "#ffffff",
          background: `linear-gradient(180deg, ${baseColor}${green ? "55" : "40"} 0%, ${green ? "#03101a" : "#101015"} 88%)`,
          border: `1px solid ${baseColor}66`,
          borderBottom: "none",
          boxShadow: `inset 0 1px 0 ${baseColor}66`,
          animationDelay: champion ? "0.05s" : position === 2 ? "0.15s" : "0.25s",
        }}
      >
        {/* Brilho que passa — só no pódio do campeão, pra dar vida sem poluir. */}
        {champion && <span className="absolute inset-0 pointer-events-none orbis-shimmer" />}
        <span className="relative" style={{ textShadow: `0 0 16px ${baseGlow}` }}>{position}</span>
        {!ALVO_IOS && premio && (
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[10.5px] font-black tracking-[.06em]"
            style={green ? { background: "#38BDF8", color: "#03101a", boxShadow: "0 6px 18px -6px rgba(56,189,248,.9)" } : { background: "#F5B800", color: "#1a1305", boxShadow: "0 6px 18px -6px rgba(245,184,0,.9)" }}>{premio}</span>
        )}
      </div>
    </div>
  );
}

// DESAFIO AO PÓDIO: qualquer um pode chamar os tops pro X1 — inclusive o 20º
// contra o 1º. No rei o botão é "DERRUBAR O REI"; nos outros, espadas vermelhas.
function DesafiarPodio({ uid, champion }: { uid: string; champion?: boolean }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  if (!TEM_X1 || !user || user.id === uid) return null;
  return (
    <button
      onClick={() => navigate(`/x1?desafiar=${uid}`)}
      className="mt-1.5 mx-auto flex items-center justify-center gap-1 rounded-lg font-black active:scale-90 transition-transform"
      style={{
        padding: champion ? "5px 10px" : "4px 8px",
        fontSize: champion ? 10 : 9,
        color: "#f87171",
        background: "linear-gradient(160deg,#3b0a0a,#1a0505)",
        border: "1px solid rgba(239,68,68,.55)",
        boxShadow: "0 0 12px rgba(239,68,68,.35)",
        textShadow: "0 0 8px rgba(239,68,68,.6)",
        letterSpacing: "0.08em",
      }}
    >
      <Swords style={{ width: champion ? 13 : 11, height: champion ? 13 : 11 }} />
      {champion ? "DERRUBAR O REI 👑" : "DESAFIAR"}
    </button>
  );
}

export function RankingPodium({ top1, top2, top3, formatCurrency, onOpenProfile, variant = "mensal", premio, premioPara, subtitulo }: Props) {
  // 02/11: o "+R$" fica no pedestal de quem leva (o verificado mais bem colocado); sem ninguém
  // verificado no pódio, nenhum pedestal mostra. Sem premioPara (outros usos), segue no 1º.
  const pilula = (e?: LeaderboardEntry, campeao = false) => (premioPara === undefined ? (campeao ? premio : null) : e && e.user_id === premioPara ? premio : null);
  if (!top1) return null;
  const green = variant === "semanal";
  const premium = variant === "premium";
  const label = !ALVO_IOS && premium ? "PÓDIO DA COMPETIÇÃO" : green ? "PÓDIO DA SEMANA" : "PÓDIO DO MÊS";
  // Mensal (global) e competição usam o DOURADO oficial do app; a liga semanal é azul (30/10, era verde).
  const labelColor = green ? "#7DD3FC" : "#F5D77A";
  const bg = green
    ? "radial-gradient(120% 70% at 50% 0%, rgba(56,189,248,0.18) 0%, #03101a 62%)"
    : "radial-gradient(120% 70% at 50% 0%, rgba(245,181,68,0.20) 0%, #120d04 62%)";
  return (
    <div
      className="rounded-2xl border p-4 pt-3"
      style={{
        borderColor: green ? "#0d3550" : "#3a2c0a",
        background: bg,
      }}
    >
      <p className="text-center tracking-[0.3em] text-[11px] mb-3" style={{ color: labelColor }}>
        {label}
      </p>
      {subtitulo && <div className="-mt-1 mb-3">{subtitulo}</div>}
      <div className="flex items-end justify-center gap-2">
        <Col entry={top2} position={2} avatarSize={56} barHeight={72} green={green} formatCurrency={formatCurrency} onOpenProfile={onOpenProfile} premio={pilula(top2)} />
        <Col entry={top1} position={1} avatarSize={80} barHeight={106} champion green={green} formatCurrency={formatCurrency} onOpenProfile={onOpenProfile} premio={pilula(top1, true)} />
        <Col entry={top3} position={3} avatarSize={52} barHeight={56} green={green} formatCurrency={formatCurrency} onOpenProfile={onOpenProfile} premio={pilula(top3)} />
      </div>
    </div>
  );
}
