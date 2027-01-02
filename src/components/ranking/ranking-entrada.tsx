/* "Próximo alvo" for who has no sale in the month yet (Rick, 02/01/2027): how much to sell to enter, instead of
   the notice "Você ainda não entrou na liga". Nobody sold yet → the first place is empty. */
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Crown, Swords } from "lucide-react";
import type { LeaderboardEntry } from "@/hooks/useLeaderboard";
import { LadoDuelo, Versus, type PessoaDuelo } from "./duelo";
import { degrausDeEntrada } from "./entrada";

const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR")}`;

function Casca({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="rounded-2xl overflow-hidden border border-[#3a2c0a] p-4 text-center" style={{ background: "radial-gradient(130% 80% at 50% 12%, rgba(245,184,0,.13) 0%, #070707 62%)" }}>
      {children}
      <button onClick={() => navigate("/daily-goals")} className="mt-4 w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground font-black text-sm py-3 rounded-xl active:scale-[0.98] transition-transform">
        <Swords className="w-4 h-4" /> ATACAR — IR VENDER
      </button>
    </div>
  );
}

export function PrimeiroLugarVazio() {
  return (
    <Casca>
      <Crown className="w-10 h-10 mx-auto mt-2 text-[#F5D77A]" style={{ filter: "drop-shadow(0 0 14px rgba(245,184,0,.5))" }} />
      <h3 className="text-[20px] leading-tight font-black text-white mt-3">O 1º lugar está vazio</h3>
      <p className="text-[13px] leading-snug text-muted-foreground mt-1.5">Quem fechar o primeiro dia de vendas do mês abre o pódio.</p>
    </Casca>
  );
}

export function RankingEntrada({ ranking, eu, formatCurrency }: { ranking: LeaderboardEntry[]; eu: PessoaDuelo; formatCurrency: (v: number) => string }) {
  const degraus = degrausDeEntrada(ranking.map((e) => Number(e.faturamento_total_mes) || 0));
  const alvo = ranking[ranking.length - 1];
  if (!degraus || !alvo) return null;
  const { entrada, proximos } = degraus;
  return (
    <Casca>
      <p className="tracking-[0.3em] text-[11px] text-[#F5D77A]">PRÓXIMO ALVO · ENTRADA</p>
      <div className="flex items-start justify-center gap-2 mt-5">
        <LadoDuelo entry={eu} position={null} tag="VOCÊ" tamanho={64} formatCurrency={formatCurrency} />
        <Versus />
        <LadoDuelo entry={alvo} position={ranking.length} tag="ALVO" tamanho={64} formatCurrency={formatCurrency} />
      </div>
      <p className="text-[10px] tracking-[0.3em] text-muted-foreground mt-3.5">VENDA E ENTRE EM {entrada.lugar}º</p>
      <p className="text-[32px] leading-tight font-black text-primary" style={{ textShadow: "0 0 26px rgba(245,184,0,.45)" }}>{formatCurrency(entrada.valor)}</p>
      {proximos.length > 0 && (
        <div className="grid gap-2 mt-2.5" style={{ gridTemplateColumns: `repeat(${proximos.length}, 1fr)` }}>
          {proximos.map((d) => (
            <div key={d.lugar} className="bg-[#100f0a] border border-[#241f12] rounded-xl py-2 px-1.5">
              <p className="text-[17px] leading-tight font-black text-primary">{d.lugar}º</p>
              <p className="text-[11px] font-semibold text-[#c9c3b6]">com {reais(d.valor)}</p>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-muted-foreground mt-2.5">Você entra quando fechar o dia de vendas.</p>
    </Casca>
  );
}
