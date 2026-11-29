/* Resultado de caixa in its own short card, Raio-X look, never mixed with the profit: money that
   came in minus money that went out; purchases become stock, so cash is not profit. */
import { Cartao, COR } from "@/components/financas/planejar/ui";
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { reais } from "./pecas";

const inteiro = (v: number) => reais(Math.round(v));

export function ResultadoCaixa({ f }: { f: FinanceiroMes }) {
  const c = f.resultados?.caixa;
  if (!c) return null;
  return (
    <Cartao>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[11px] font-black tracking-[.14em]" style={{ color: COR.mute }}>RESULTADO DE CAIXA</p>
        <p className="text-[17px] font-extrabold tabular-nums whitespace-nowrap" style={{ color: c.valor < 0 ? COR.coral : COR.texto }}>
          {c.valor < 0 ? `− ${inteiro(Math.abs(c.valor))}` : inteiro(c.valor)}
        </p>
      </div>
      <p className="text-[12.5px] mt-1" style={{ color: COR.mute }}>
        Entrou {inteiro(c.recebido)}, saiu {inteiro(c.despesas + c.compras)}. Caixa não é lucro: as compras viram estoque.
      </p>
    </Cartao>
  );
}
