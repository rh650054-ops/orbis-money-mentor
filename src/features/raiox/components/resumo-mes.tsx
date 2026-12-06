/* 2 · Resultado financeiro (06/12 redesign): the difference first, in the Resumo's premium look;
   entradas (green) and saídas (red) under it; one short line with the comparison / pace. */
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { COR } from "@/components/financas/planejar/ui";
import { ritmo, type Analise } from "@/components/financas/analise/tipos";
import type { ResumoRX } from "../types";
import { mesCurto, variacao } from "../lib/raiox";
import { inteiro, reais } from "./pecas";

export function ResumoMes({ r, anterior, mesAnt, analise }: { r: ResumoRX; anterior: ResumoRX | null | undefined; mesAnt: string; analise?: Analise }) {
  const dif = r.entrou - r.saiu;
  const rt = analise?.corrente ? ritmo(analise) : null;
  const v = anterior ? variacao(r.saiu, anterior.saiu) : null;
  const nota = rt
    ? `Gasto pessoal ${rt.estado === "igual" ? "no seu ritmo" : `${inteiro(Math.abs(rt.dif))} ${rt.estado === "acima" ? "acima" : "abaixo"} do seu ritmo`} até hoje${analise?.projecao ? ` · fecha em ~${inteiro(analise.projecao)}` : ""}`
    : v !== null ? `Saídas ${v > 0 ? "+" : ""}${v}% vs ${mesCurto(mesAnt)}` : null;
  const corNota = rt ? (rt.estado === "acima" ? COR.coral : rt.estado === "abaixo" ? COR.verde : COR.mute) : v !== null && v > 5 ? COR.coral : COR.mute;
  return (
    <section aria-label="Resultado do mês" className="rounded-[18px] border px-4 pt-4 pb-3.5"
      style={{ background: "linear-gradient(170deg,#17130a 0%,#121211 70%)", borderColor: "rgba(245,184,0,.32)" }}>
      <p className="text-[12px] font-semibold" style={{ color: COR.sub }}>Diferença entre entradas e saídas</p>
      <p className="text-[30px] font-black tabular-nums leading-tight tracking-tight mt-0.5 whitespace-nowrap" style={{ color: dif < 0 ? COR.coral : COR.verde }}>
        {dif < 0 ? "− " : "+ "}{reais(Math.abs(dif))}
      </p>
      <div className="grid grid-cols-2 gap-4 mt-3 pt-3 border-t" style={{ borderColor: "rgba(255,255,255,.08)" }}>
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[12px] font-semibold" style={{ color: COR.verde }}><ArrowDownLeft className="w-3.5 h-3.5" aria-hidden />Entradas</p>
          <p className="text-[15px] font-black tabular-nums mt-0.5" style={{ color: COR.texto }}>{reais(r.entrou)}</p>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[12px] font-semibold" style={{ color: COR.coral }}><ArrowUpRight className="w-3.5 h-3.5" aria-hidden />Saídas</p>
          <p className="text-[15px] font-black tabular-nums mt-0.5" style={{ color: COR.texto }}>{reais(r.saiu)}</p>
        </div>
      </div>
      <p className="text-[11.5px] mt-2.5" style={{ color: COR.mute }}>
        {r.lancamentos.toLocaleString("pt-BR")} movimentações · {r.bancos.length} {r.bancos.length === 1 ? "conta" : "contas"}
        {nota && <span style={{ color: corNota }}> · {nota}</span>}
      </p>
    </section>
  );
}
