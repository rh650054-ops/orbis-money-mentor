/* E8 (Rick, 29/11/2026): the cash result in its own card, never mixed with the profit. Money that
   came in minus money that went out; purchases are cash out but became stock, so cash is not profit. */
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { Cartao, COR, reais } from "./pecas";

export function ResultadoCaixa({ f }: { f: FinanceiroMes }) {
  const c = f.resultados?.caixa;
  if (!c) return null;
  return (
    <Cartao rotulo="Resultado de caixa">
      <p className="text-[11.5px] font-black uppercase tracking-[.14em]" style={{ color: COR.sub }}>Resultado de caixa</p>
      <p className="text-[24px] font-black tabular-nums leading-none mt-2.5" style={{ color: c.valor < 0 ? COR.vermelho : COR.texto }}>
        {c.valor < 0 ? `− ${reais(Math.round(Math.abs(c.valor)))}` : reais(Math.round(c.valor))}
      </p>
      <p className="text-[12.5px] mt-2" style={{ color: COR.mute }}>
        Entrou {reais(Math.round(c.recebido))}, saiu {reais(Math.round(c.despesas + c.compras))}. Caixa não é lucro: as compras viram estoque.
      </p>
    </Cartao>
  );
}
