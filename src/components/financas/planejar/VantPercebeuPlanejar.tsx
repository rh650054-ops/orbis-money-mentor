/* VANT PERCEBEU (Planejar, 06/12): uma leitura curta do planejamento, só com os números que a
   aba já mostra (o que falta, a meta por dia, a próxima conta sem reserva) e "Ver planejamento". */
import { ChevronRight, Sparkles } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { COR, haptic } from "./ui";
import type { ContaVM } from "./tipos";

const reais = (v: number) => formatCurrency(v).replace(/,00$/, "");
const quando = (d: number) => (d <= 0 ? "hoje" : d === 1 ? "amanhã" : `em ${d} dias`);

export function leituraPlanejar(contas: ContaVM[], falta: number, metaDia: number): string | null {
  if (contas.length === 0) return null;
  if (falta <= 0.005) return "Seu mês está blindado. O que você guardar agora vai para as suas metas.";
  const prox = contas
    .filter((c) => !c.pagaCiclo && !c.vencida && !c.coberta && c.venceEm != null && c.venceEm <= 7 && c.falta > 0)
    .sort((a, b) => (a.venceEm ?? 99) - (b.venceEm ?? 99))[0];
  if (prox) return `${prox.nome} vence ${quando(prox.venceEm ?? 0)} e ainda faltam ${reais(prox.falta)} para ela. O guardar de hoje vai primeiro para ela.`;
  return `Guardando ${reais(metaDia)} por dia de trabalho, você blinda seu mês antes do próximo vencimento.`;
}

export function VantPercebeuPlanejar({ texto, onVer }: { texto: string | null; onVer: () => void }) {
  if (!texto) return null;
  return (
    <section aria-label="Vant percebeu" className="rounded-[18px] border px-4 py-3.5"
      style={{ background: "linear-gradient(170deg,#1a1405 0%,#121211 75%)", borderColor: "rgba(245,184,0,.32)" }}>
      <p className="flex items-center gap-1.5 text-[13.5px] font-black" style={{ color: COR.texto }}>
        <Sparkles className="w-4 h-4" style={{ color: COR.ouro }} aria-hidden /> VANT Percebeu
      </p>
      <p className="text-[13.5px] mt-1.5 leading-snug" style={{ color: COR.texto }}>{texto}</p>
      <button type="button" onClick={() => { haptic(); onVer(); }}
        className="mt-1.5 -ml-1 min-h-9 px-1 rounded-[8px] inline-flex items-center gap-0.5 text-[13px] font-bold active:bg-white/[.05]" style={{ color: COR.ouro }}>
        Ver planejamento <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.6} aria-hidden />
      </button>
    </section>
  );
}
