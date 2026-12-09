/* 4 · Meu negócio from the VANT Financial Core (Rick, 29/11/2026 16:55): compact, in the Raio-X
   look (same card, labels and number sizes). Profit first, with its seal (Calculado / Estimado /
   Incompleto) and always on one line; then revenue, costs and expenses; stock; one way into the
   details ("Entender meu lucro"). Nothing to classify here.
   05/12 refino: the seal is a dot beside the title (which says apurado / estimado / não apurado). */
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Cartao, COR, haptic } from "@/components/financas/planejar/ui";
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { reais } from "./pecas";
import { manchete } from "./meu-negocio-manchete";
import { custosCore } from "../lib/custos-core";
import { CompletarCustos } from "@/features/fechamento-custos";

export interface HojeProps { vendidoHoje: number; fiadoHoje: number }

const inteiro = (v: number) => reais(Math.round(v));
const SELO: Record<string, string> = { Calculado: COR.verde, Estimado: COR.ouro, Incompleto: COR.mute };

function Numero({ rotulo, valor, cor }: { rotulo: string; valor: string; cor: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-black tracking-[.14em]" style={{ color: COR.mute }}>{rotulo}</p>
      <p className="text-[17px] font-extrabold tabular-nums leading-tight whitespace-nowrap" style={{ color: cor }}>{valor}</p>
    </div>
  );
}

/** What the heading says when the server has no "resultados" (older server). Exported for the tests. */
export function leitura(f: FinanceiroMes) {
  if (f.status === "sem_custos") return { selo: "Incompleto", nota: "informe o custo dos produtos para calcular" };
  // 30/11: part of the cost unknown = incompleto (never an estimate); estimado = cost by the merchandise bought
  if (f.status === "incompleto") return { selo: "Incompleto", nota: `${reais(f.faturamento_sem_custo)} vendidos sem custo` };
  if (f.status === "estimado") return { selo: "Estimado", nota: "custo estimado pelo gasto com mercadoria" };
  if (f.despesas_pendentes.n > 0) return { selo: "Estimado", nota: "falta confirmar um gasto" };
  return { selo: null, nota: "com o custo de cada venda e todas as despesas" };
}

export function MeuNegocioCore({ f, userId }: { f: FinanceiroMes; hoje?: HojeProps; userId?: string }) {
  const navigate = useNavigate();
  const m = manchete(f, leitura(f));
  const corSelo = m.selo ? SELO[m.selo] ?? COR.ouro : COR.verde;
  // 17:27: costs and expenses are ONE figure (the report's), its categories one tap away
  const cc = custosCore(f);
  const [aberto, setAberto] = useState(false);
  // 04/12: days sold without a known cost can be completed here (automatic closes, earlier days)
  const [completar, setCompletar] = useState(false);
  // 05/12 15:25: ask only when there is nothing to calculate from (no automatic cost)
  const faltaCusto = !!userId && !f.custo_automatico && (f.status === "incompleto" || f.status === "sem_custos") && f.faturamento_sem_custo > 0;
  return (
    <Cartao>
      {/* 05/12 refino: the title already says apurado / estimado / não apurado; the seal is a discreet dot */}
      <p className="flex items-center gap-1.5 text-[11px] font-black tracking-[.14em] uppercase" style={{ color: COR.mute }}>
        <span aria-hidden className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: corSelo }} />
        {m.titulo}{m.selo && <span className="sr-only"> ({m.selo})</span>}
      </p>
      <p className="mt-1.5 font-black tabular-nums leading-none tracking-tight whitespace-nowrap text-[30px]" style={{ color: m.cor }}>{m.texto}</p>
      <p className="text-[12px] mt-1.5 leading-snug" style={{ color: COR.mute }}>{m.nota}</p>
      {faltaCusto && (
        <>
          <button type="button" onClick={() => setCompletar(true)} className="mt-1 min-h-9 text-[13px] font-extrabold flex items-center gap-1" style={{ color: COR.ouro }}>
            Completar custos <ChevronRight className="w-4 h-4" strokeWidth={2.6} />
          </button>
          {completar && <CompletarCustos userId={userId} open onOpenChange={setCompletar} />}
        </>
      )}
      <div className="grid grid-cols-2 gap-3 mt-3.5 pt-3 border-t" style={{ borderColor: "rgba(255,255,255,.06)" }}>
        <Numero rotulo="FATURAMENTO" valor={inteiro(f.faturamento)} cor={COR.texto} />
        <button type="button" aria-expanded={aberto} onClick={() => { haptic(); setAberto((v) => !v); }}
          className="min-w-0 text-left rounded-[10px] -m-1 p-1 active:bg-white/[.05]">
          <p className="text-[11px] font-black tracking-[.1em] flex items-center gap-1 whitespace-nowrap" style={{ color: COR.mute }}>
            CUSTOS E DESPESAS <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${aberto ? "rotate-180" : ""}`} strokeWidth={2.6} />
          </p>
          <p className="text-[17px] font-extrabold tabular-nums leading-tight whitespace-nowrap" style={{ color: cc.total > 0 ? COR.coral : COR.texto }}>{inteiro(cc.total)}</p>
        </button>
      </div>
      {aberto && (
        <ul className="mt-2.5 space-y-1.5" aria-label="Custos e despesas por categoria">
          {cc.linhas.map((l) => (
            <li key={l.chave} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[13px]" style={{ color: COR.sub }}>{l.titulo}</span>
              <span className="text-[13.5px] font-bold tabular-nums whitespace-nowrap" style={{ color: COR.coral }}>{inteiro(l.valor)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-2 mt-3 pt-1 border-t" style={{ borderColor: "rgba(255,255,255,.06)" }}>
        <span className="text-[12.5px] pt-2 whitespace-nowrap" style={{ color: COR.mute }}>
          Estoque <b className="font-bold tabular-nums" style={{ color: COR.sub }}>{inteiro(f.estoque)}</b>
        </span>
        <button type="button" onClick={() => { haptic(); navigate("/insights?periodo=mes"); }}
          className="group min-h-11 px-2 -mr-2 rounded-[12px] inline-flex items-center gap-0.5 text-[14px] font-extrabold whitespace-nowrap shrink-0 active:bg-white/[.05]"
          style={{ color: COR.ouro }}>
          Entender meu lucro <ChevronRight className="w-4 h-4 transition-transform duration-100 group-active:translate-x-0.5" strokeWidth={2.6} />
        </button>
      </div>
    </Cartao>
  );
}
