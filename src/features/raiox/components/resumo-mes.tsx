/* 2 · Resultado financeiro (06/12 redesign, premium pass): the Resumo's hero look — gold glow
   from the corner, the difference big and centered, entradas / saídas as two pills, a thin bar
   of how much of what came in went out, and one short line with the pace / comparison. */
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { COR } from "@/components/financas/planejar/ui";
import { ritmo, type Analise } from "@/components/financas/analise/tipos";
import type { ResumoRX } from "../types";
import { mesCurto, variacao } from "../lib/raiox";
import { inteiro, reais } from "./pecas";

function Brilho() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute inset-0" style={{ background: "radial-gradient(80% 90% at 85% 0%, rgba(245,184,0,.13) 0%, rgba(245,184,0,0) 60%)" }} />
      <div className="absolute rounded-full" style={{
        width: 320, height: 320, right: -230, top: -250, background: "#0a0a09",
        boxShadow: "inset 5px -5px 7px -5px rgba(255,226,140,.8), inset 14px -12px 26px -16px rgba(245,184,0,.45), -8px 8px 30px -12px rgba(245,184,0,.32)",
      }} />
    </div>
  );
}

function Pilula({ rotulo, valor, cor, icone }: { rotulo: string; valor: number; cor: string; icone: React.ReactNode }) {
  return (
    <div className="min-w-0 flex-1 rounded-[14px] px-3 py-2 flex flex-col items-center" style={{ background: "#151513", border: `1px solid ${COR.borda}` }}>
      <span className="flex items-center gap-1 text-[11.5px] font-semibold" style={{ color: cor }}>{icone}{rotulo}</span>
      <span className="text-[15px] font-black tabular-nums whitespace-nowrap mt-0.5" style={{ color: COR.texto }}>{reais(valor)}</span>
    </div>
  );
}

export function ResumoMes({ r, anterior, mesAnt, analise }: { r: ResumoRX; anterior: ResumoRX | null | undefined; mesAnt: string; analise?: Analise }) {
  const dif = r.entrou - r.saiu;
  const rt = analise?.corrente ? ritmo(analise) : null;
  const v = anterior ? variacao(r.saiu, anterior.saiu) : null;
  const nota = rt
    ? `Gasto pessoal ${rt.estado === "igual" ? "no seu ritmo" : `${inteiro(Math.abs(rt.dif))} ${rt.estado === "acima" ? "acima" : "abaixo"} do seu ritmo`} até hoje${analise?.projecao ? ` · fecha em ~${inteiro(analise.projecao)}` : ""}`
    : v !== null ? `Saídas ${v > 0 ? "+" : ""}${v}% vs ${mesCurto(mesAnt)}` : null;
  const corNota = rt ? (rt.estado === "acima" ? COR.coral : rt.estado === "abaixo" ? COR.verde : COR.mute) : v !== null && v > 5 ? COR.coral : COR.mute;
  const texto = `${dif < 0 ? "− " : "+ "}${reais(Math.abs(dif))}`;
  const usou = r.entrou > 0 ? r.saiu / r.entrou : null;
  return (
    <section aria-label="Resultado do mês" className="relative isolate overflow-hidden rounded-[22px] border px-4 pt-5 pb-4 text-center"
      style={{ background: "#0d0d0c", borderColor: "rgba(245,184,0,.28)" }}>
      <Brilho />
      <p className="text-[12.5px] font-semibold" style={{ color: COR.sub }}>Diferença entre entradas e saídas</p>
      <p className={`font-black tabular-nums leading-none tracking-tight mt-2 whitespace-nowrap ${texto.length > 13 ? "text-[28px]" : "text-[32px]"}`}
        style={{ color: dif < 0 ? COR.coral : COR.verde }}>{texto}</p>
      <div className="flex gap-2 mt-4">
        <Pilula rotulo="Entradas" valor={r.entrou} cor={COR.verde} icone={<ArrowDownLeft className="w-3.5 h-3.5" aria-hidden />} />
        <Pilula rotulo="Saídas" valor={r.saiu} cor={COR.coral} icone={<ArrowUpRight className="w-3.5 h-3.5" aria-hidden />} />
      </div>
      {usou != null && (
        <div className="mt-3.5 text-left">
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(61,214,140,.18)" }}
            role="img" aria-label={`As saídas foram ${Math.round(usou * 100)}% das entradas`}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, usou * 100)}%`, background: usou > 1 ? COR.coral : "linear-gradient(90deg,#D9A800,#FFC800)" }} />
          </div>
          <p className="text-[11.5px] mt-1.5 flex justify-between gap-2" style={{ color: COR.mute }}>
            <span>Saiu <b style={{ color: usou > 1 ? COR.coral : COR.sub }}>{Math.round(usou * 100)}%</b> do que entrou</span>
            <span>{r.lancamentos.toLocaleString("pt-BR")} movimentações · {r.bancos.length} {r.bancos.length === 1 ? "conta" : "contas"}</span>
          </p>
        </div>
      )}
      {usou == null && <p className="text-[11.5px] mt-3" style={{ color: COR.mute }}>{r.lancamentos.toLocaleString("pt-BR")} movimentações · {r.bancos.length} {r.bancos.length === 1 ? "conta" : "contas"}</p>}
      {nota && <p className="text-[11.5px] mt-2 text-left" style={{ color: corNota }}>{nota}</p>}
    </section>
  );
}
