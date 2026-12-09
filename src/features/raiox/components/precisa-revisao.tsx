/* 5 · Precisa de revisão (06/12 redesign): one compact row — how many movements need a category,
   opening the existing review sheet; Vant's questions about the month as a second short row. */
import { ChevronRight, HelpCircle, ListChecks } from "lucide-react";
import { COR, haptic } from "@/components/financas/planejar/ui";
import { inteiro } from "./pecas";

function Linha({ icone, titulo, sub, onClick }: { icone: React.ReactNode; titulo: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={() => { haptic(); onClick(); }}
      className="w-full flex items-center gap-3 text-left py-3 active:opacity-80">
      <span aria-hidden className="w-9 h-9 rounded-[10px] shrink-0 flex items-center justify-center" style={{ background: "rgba(245,184,0,.09)", border: "1px solid rgba(245,184,0,.18)" }}>{icone}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-black" style={{ color: COR.texto }}>{titulo}</span>
        <span className="block text-[12px] leading-snug" style={{ color: COR.mute }}>{sub}</span>
      </span>
      <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "#5c5850" }} aria-hidden />
    </button>
  );
}

export function PrecisaRevisao({ qtd, total, perguntas, onRevisar, onPerguntas }: {
  qtd: number; total: number; perguntas: number; onRevisar: () => void; onPerguntas: () => void;
}) {
  if (qtd === 0 && perguntas === 0) return null;
  return (
    <section aria-label="Precisa de revisão" className="rounded-[20px] border px-4 divide-y divide-white/[.06]" style={{ background: "linear-gradient(170deg,#141310 0%,#0f0f0e 60%)", borderColor: COR.borda }}>
      {qtd > 0 && (
        <Linha icone={<ListChecks className="w-4 h-4" style={{ color: COR.ouro }} />} titulo="Precisa de revisão" onClick={onRevisar}
          sub={`${qtd} ${qtd === 1 ? "movimentação precisa" : "movimentações precisam"} de classificação${total > 0 ? ` · ${inteiro(total)}` : ""}`} />
      )}
      {perguntas > 0 && (
        <Linha icone={<HelpCircle className="w-4 h-4" style={{ color: COR.sub }} />} titulo={`${perguntas} ${perguntas === 1 ? "pergunta" : "perguntas"} da Vant`} onClick={onPerguntas}
          sub="Sobre movimentações do mês" />
      )}
    </section>
  );
}
