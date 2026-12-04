/* Resumo · VANT Percebeu: the FIRST alert the Raio-X already shows ("Vant percebeu"), same source
   (financas_rastreador, a database function: no AI involved, so the AI consent is untouched), same
   filter and same wording rules. No alert → the card is not rendered. Tapping opens the Raio-X. */
import { ChevronRight, Sparkles } from "lucide-react";
import { COR, reais } from "../pecas";

const MASCARA = "R$ •••••";

export interface AlertaResumo { rotulo: string; total: number; esperado: number }

/** Same sentence rules as components/financas/analise/VantPercebeu (02/11): with a teto it talks
 *  about the teto, never "passou" while it has not. Exported for the tests. */
export function frasePercebeu(a: AlertaResumo, corrente: boolean, teto: number | undefined, oculto: boolean) {
  const din = (v: number) => (oculto ? MASCARA : reais(v));
  const comTeto = teto != null && teto > 0;
  const passou = comTeto && a.total > teto;
  const titulo = !comTeto ? "acima do seu normal" : passou ? "passou do teto" : `já usou ${Math.round((a.total / teto) * 100)}% do teto`;
  const linha = comTeto
    ? `${din(a.total)} de ${din(teto)}${corrente ? " até hoje" : " no mês"}`
    : `${din(a.total)} ${corrente ? "até hoje" : "no mês"} · esperado ${din(a.esperado)}`;
  return { titulo: `${a.rotulo} ${comTeto ? titulo : `está ${titulo}`}`, linha };
}

export function VantPercebeuResumo({ alerta, teto, oculto, onVer }: { alerta: AlertaResumo; teto?: number; oculto: boolean; onVer: () => void }) {
  const f = frasePercebeu(alerta, true, teto, oculto);
  return (
    <button type="button" onClick={onVer} aria-label={`Vant percebeu: ${f.titulo}. Ver no Raio-X`}
      className="orbis-card-in w-full text-left rounded-[20px] border p-4 flex items-center gap-3 active:scale-[0.99] transition"
      style={{ background: COR.cartao, borderColor: COR.borda }}>
      <span aria-hidden className="w-10 h-10 rounded-[12px] shrink-0 flex items-center justify-center" style={{ background: "rgba(245,184,0,.12)" }}>
        <Sparkles className="w-5 h-5" strokeWidth={2.2} style={{ color: COR.ouro }} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[11px] font-black uppercase tracking-[.14em]" style={{ color: COR.ouro }}>Vant percebeu</span>
        <span className="block text-[14.5px] font-bold leading-snug mt-0.5" style={{ color: COR.texto }}>{f.titulo}</span>
        <span className="block text-[12px] mt-0.5 tabular-nums truncate" style={{ color: COR.sub }}>{f.linha}</span>
      </span>
      <ChevronRight aria-hidden className="w-5 h-5 shrink-0" strokeWidth={2.4} style={{ color: COR.ouro }} />
    </button>
  );
}
