/* Resultado de caixa in its own short card, Raio-X look, never mixed with the profit: money that
   came in minus money that went out; purchases become stock, so cash is not profit.
   05/12 refino: one compact line (title left, value right); the explanation opens on a tap. */
import { useState } from "react";
import { Info } from "lucide-react";
import { Cartao, COR } from "@/components/financas/planejar/ui";
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { reais } from "./pecas";

const inteiro = (v: number) => reais(Math.round(v));

export function ResultadoCaixa({ f }: { f: FinanceiroMes }) {
  const [aberto, setAberto] = useState(false);
  const c = f.resultados?.caixa;
  if (!c) return null;
  return (
    <Cartao className="py-2.5">
      <button type="button" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}
        className="w-full min-h-9 flex items-center justify-between gap-3 text-left active:opacity-70">
        <span className="flex items-center gap-1.5 text-[11px] font-black tracking-[.14em]" style={{ color: COR.mute }}>
          RESULTADO DE CAIXA <Info className="w-3.5 h-3.5" aria-label="O que é" />
        </span>
        <span className="text-[16px] font-extrabold tabular-nums whitespace-nowrap" style={{ color: c.valor < 0 ? COR.coral : COR.texto }}>
          {c.valor < 0 ? `− ${inteiro(Math.abs(c.valor))}` : inteiro(c.valor)}
        </span>
      </button>
      {aberto && (
        <p className="text-[12.5px] mt-1 mb-1" style={{ color: COR.mute }}>
          Entrou {inteiro(c.recebido)}, saiu {inteiro(c.despesas + c.compras)}. Caixa não é lucro: as compras viram estoque.
        </p>
      )}
    </Cartao>
  );
}
