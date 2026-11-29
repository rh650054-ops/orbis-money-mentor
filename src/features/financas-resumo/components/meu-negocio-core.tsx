/* 4 · Meu negócio from the VANT Financial Core (29/11/2026).
   Rick, 29/11 16:18: compact. Profit (calculated or estimated, said by the seal), revenue, costs
   identified, operating expenses, stock, and one button to understand the profit. Everything else
   (pending items, what is to receive, origins) lives in the details, not in the Resumo. */
import { useNavigate } from "react-router-dom";
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { Atalho, Cartao, COR, reais } from "./pecas";
import { manchete } from "./meu-negocio-manchete";

export interface HojeProps { vendidoHoje: number; fiadoHoje: number }

export function Linha({ rotulo, valor, cor = COR.texto }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5" style={{ borderTop: `1px solid ${COR.linha}` }}>
      <p className="text-[14px] font-semibold" style={{ color: COR.sub }}>{rotulo}</p>
      <p className="text-[15px] font-black tabular-nums shrink-0" style={{ color: cor }}>{valor}</p>
    </div>
  );
}

const SELO: Record<string, string> = { Calculado: COR.verde, Estimado: COR.ouro, Incompleto: COR.mute };

/** What the heading says when the server has no "resultados" (older server). Exported for the tests. */
export function leitura(f: FinanceiroMes) {
  if (f.status === "sem_custos") return { selo: "Incompleto", nota: "informe o custo dos produtos para calcular" };
  if (f.status === "incompleto") return { selo: "Estimado", nota: `${reais(f.faturamento_sem_custo)} vendidos sem custo` };
  if (f.despesas_pendentes.n > 0) return { selo: "Estimado", nota: "falta confirmar um gasto" };
  return { selo: null, nota: "com o custo de cada venda e todas as despesas" };
}

const menos = (v: number) => (v > 0 ? `− ${reais(Math.round(v))}` : reais(0));

export function MeuNegocioCore({ f }: { f: FinanceiroMes; hoje?: HojeProps }) {
  const navigate = useNavigate();
  const m = manchete(f, leitura(f));
  const cor = m.selo ? SELO[m.selo] ?? COR.ouro : COR.verde;
  return (
    <Cartao rotulo="Meu negócio">
      <div className="flex items-center gap-2">
        <p className="text-[11.5px] font-black uppercase tracking-[.14em]" style={{ color: COR.sub }}>{m.titulo}</p>
        {m.selo && (
          <span className="text-[10.5px] font-black uppercase tracking-[.12em] rounded-full px-2 py-0.5"
            style={{ color: cor, border: `1px solid ${cor}` }}>{m.selo}</span>
        )}
      </div>
      <p className="text-[30px] font-black tabular-nums leading-none tracking-tight mt-2.5 whitespace-nowrap" style={{ color: m.cor }}>{m.texto}</p>
      <p className="text-[12.5px] mt-1.5" style={{ color: COR.mute }}>{m.nota}</p>
      <div className="mt-3">
        <Linha rotulo="Faturamento" valor={reais(Math.round(f.faturamento))} />
        <Linha rotulo="Custos identificados" valor={menos(f.cmv)} cor={f.cmv > 0 ? COR.vermelho : COR.texto} />
        <Linha rotulo="Despesas operacionais" valor={menos(f.despesas_operacionais)} cor={f.despesas_operacionais > 0 ? COR.vermelho : COR.texto} />
        <Linha rotulo="Capital em estoque" valor={reais(Math.round(f.estoque))} />
      </div>
      <Atalho onClick={() => navigate("/insights?periodo=mes")}>Entender meu lucro</Atalho>
    </Cartao>
  );
}
