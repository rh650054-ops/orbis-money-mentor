/* Pix, card and cash, all open, for who has no bank reading the day (Rick, 02/01/2027: "quanto foi Pix,
   quanto foi cartão, quanto foi dinheiro"). Says how much is still missing; never invents a sale. */
import { Banknote, CreditCard } from "lucide-react";
import pixLogo from "@/assets/pix-logo.png";
import { formatCurrency } from "@/shared/lib/utils";
import { MoneyInput } from "@/shared/ui/money-input";
import { contaDasFormas, type Formas } from "../lib/conta";
import { Linha } from "./linha";

const CAMPOS = [["pix", "Pix"], ["cartao", "Cartão"], ["dinheiro", "Dinheiro"]] as const;

export function CamposFormas({ vendeu, formas, onFormas }: { vendeu: number; formas: Formas; onFormas: (f: Formas) => void }) {
  const { falta, passou } = contaDasFormas(vendeu, formas);
  return (
    <div className="space-y-2">
      {CAMPOS.map(([k, nome]) => (
        <div key={k} className="relative">
          <label htmlFor={`forma-${k}`} className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-2.5 text-[14px] font-semibold text-foreground pointer-events-none">
            {k === "pix" ? <img src={pixLogo} alt="" className="w-5 h-5 object-contain" /> : k === "cartao" ? <CreditCard className="w-5 h-5 text-muted-foreground" /> : <Banknote className="w-5 h-5 text-muted-foreground" />}
            {nome}
          </label>
          <MoneyInput id={`forma-${k}`} value={formas[k]} onChange={(v) => onFormas({ ...formas, [k]: v })} placeholder="0,00" className="h-12 pl-32 pr-3.5 text-right text-lg font-black tabular-nums" />
        </div>
      ))}
      {passou > 0 ? <Linha tom="alerta">Passou {formatCurrency(passou)} do que você vendeu. Confira os valores. Se faltou lançar uma venda, lance antes de fechar.</Linha>
        : falta > 0 ? <Linha tom="alerta">Falta dizer {formatCurrency(falta)}.</Linha>
        : <Linha tom="ok">Fechou os {formatCurrency(vendeu)}.</Linha>}
    </div>
  );
}
