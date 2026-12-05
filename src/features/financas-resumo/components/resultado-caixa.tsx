/* Resultado de caixa in its own short card, never mixed with the profit: money that came in minus
   money that went out; purchases become stock, so cash is not profit.
   05/12 refino (Raio-X look): one row — title left, value right; the explanation opens on a tap. */
import { Wallet } from "lucide-react";
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { COR, reais } from "./pecas";
import { LinhaResumo } from "./linha-resumo";

const inteiro = (v: number) => reais(Math.round(v));

export function ResultadoCaixa({ f }: { f: FinanceiroMes }) {
  const c = f.resultados?.caixa;
  if (!c) return null;
  return (
    <LinhaResumo rotulo="Resultado de caixa" titulo="Resultado de caixa" sub="Não é lucro · compras viram estoque"
      icone={<Wallet className="w-4 h-4" style={{ color: COR.sub }} />}
      valor={c.valor < 0 ? `− ${inteiro(Math.abs(c.valor))}` : inteiro(c.valor)} corValor={c.valor < 0 ? COR.vermelho : COR.texto}
      explicacao={<>Entrou {inteiro(c.recebido)}, saiu {inteiro(c.despesas + c.compras)}. Caixa não é lucro: as compras viram estoque.</>} />
  );
}
