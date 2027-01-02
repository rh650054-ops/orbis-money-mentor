/* The cash of the day, typed once at the closing (Rick, 02/01/2027): "ele vai colocar o tanto que ele
   fez no dinheiro". Only shows when VANT Quick registered sales with no form. */
import type { ReactNode } from "react";
import { Banknote, Check, CircleAlert } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { MoneyInput } from "@/shared/ui/money-input";
import { contaDoDinheiro } from "../lib/conta";

interface Props {
  vendeu: number;
  /** Pix + card machine the bank showed today; null = no bank: the rest becomes Pix */
  caiu: number | null;
  cartao: number;
  valor: number;
  respondeu: boolean;
  /** cash already chosen in the app, sale by sale */
  marcado: number;
  gorjeta: number;
  /** "Finalizar dia" was tapped with no answer */
  pedindo: boolean;
  onValor: (v: number) => void;
  onDepois: () => void;
}

export function PassoDinheiro({ vendeu, caiu, cartao, valor, respondeu, marcado, gorjeta, pedindo, onValor, onDepois }: Props) {
  const c = contaDoDinheiro({ vendeu, dinheiro: valor, cartao, caiu });
  return (
    <div id="passo-dinheiro" className={`rounded-xl bg-card border px-3.5 py-3.5 space-y-3 scroll-mt-24 ${pedindo ? "border-primary" : "border-primary/45"}`}>
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0"><Banknote className="w-[18px] h-[18px]" /></span>
        <div className="flex-1 min-w-0">
          <label htmlFor="dinheiro-do-dia" className="block text-[15px] font-bold text-foreground leading-snug">Quanto você recebeu em dinheiro?</label>
          {(marcado > 0 || gorjeta > 0) && (
            <p className="text-xs text-muted-foreground mt-0.5">
              Ponha o total do dia{gorjeta > 0 ? ", com a gorjeta" : ""}.{marcado > 0 ? ` No app você já marcou ${formatCurrency(marcado)}.` : ""}
            </p>
          )}
        </div>
      </div>

      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
        <MoneyInput id="dinheiro-do-dia" value={valor} onChange={onValor} placeholder="0,00" className="h-14 pl-11 pr-3.5 text-right text-[22px] font-black tabular-nums" />
      </div>

      {respondeu ? <Resultado vendeu={vendeu} valor={valor} cartao={cartao} {...c} /> : (
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => onValor(0)} className="h-10 px-3.5 rounded-lg bg-muted text-foreground text-[13px] font-semibold active:scale-[0.98] transition-transform">Não teve dinheiro</button>
          {pedindo && <button type="button" onClick={onDepois} className="h-10 px-2 text-[13px] font-semibold text-muted-foreground active:scale-[0.98] transition-transform">Deixar pra depois</button>}
        </div>
      )}
    </div>
  );
}

function Resultado({ vendeu, valor, cartao, caiu, falta, sobra, passou }: ReturnType<typeof contaDoDinheiro> & { vendeu: number; valor: number; cartao: number }) {
  if (passou > 0) {
    return <Linha tom="alerta">Passou {formatCurrency(passou)} do que você vendeu hoje. Confira o valor. Se faltou lançar uma venda, toque em Voltar e lance.</Linha>;
  }
  if (caiu == null) {
    return <Linha tom="ok">{formatCurrency(valor)} em dinheiro e {formatCurrency(falta)} no Pix.</Linha>;
  }
  if (sobra > 0) {
    return <Linha tom="alerta">Sobram {formatCurrency(sobra)}: entrou mais do que você lançou. Pode ser venda esquecida ou troco. A VANT não cria venda com isso.</Linha>;
  }
  if (falta > 0) {
    return <Linha tom="alerta">Faltam {formatCurrency(falta)} pra fechar os {formatCurrency(vendeu)}. Pode ser Pix que ainda vai cair ou alguém que não pagou.</Linha>;
  }
  return <Linha tom="ok">Bateu: {formatCurrency(caiu)} {cartao > 0 ? "em Pix e cartão" : "no Pix"} e {formatCurrency(valor)} em dinheiro.</Linha>;
}

function Linha({ tom, children }: { tom: "ok" | "alerta"; children: ReactNode }) {
  const Icone = tom === "ok" ? Check : CircleAlert;
  return (
    <p role="status" className={`flex items-start gap-2 text-[13px] leading-snug ${tom === "ok" ? "text-success" : "text-warning"}`}>
      <Icone className="w-4 h-4 mt-px shrink-0" /> <span>{children}</span>
    </p>
  );
}
