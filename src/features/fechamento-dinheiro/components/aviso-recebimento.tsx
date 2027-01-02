/* Under the payment rows of the closing, which stay as they always were (Rick, 02/01/2027: "gosto mais
   desse jeito o começo"). Silent while nothing is wrong: what is missing is said by "Caiu no bolso".
   It only speaks when the values pass what was sold, or when "Finalizar" is tapped with something to say. */
import { formatCurrency } from "@/shared/lib/utils";
import { Linha } from "./linha";

interface Props {
  /** typed above what was sold: it cannot be saved */
  passou: number;
  /** cash + bank above what was sold: said, never turned into a sale */
  sobra: number;
  /** still to be said */
  falta: number;
  /** the bank read the day: only the cash is asked */
  soDinheiro: boolean;
  /** "Finalizar dia" was tapped with something still to say */
  pedindo: boolean;
  /** "there was no cash" (bank) or "the rest was not paid" (no bank) */
  onNada: () => void;
  onDepois: () => void;
}

export function AvisoRecebimento({ passou, sobra, falta, soDinheiro, pedindo, onNada, onDepois }: Props) {
  if (passou > 0) return <Linha tom="alerta">Passou {formatCurrency(passou)} do que você vendeu. Confira o valor. Se faltou lançar uma venda, toque em Voltar e lance.</Linha>;
  if (sobra > 0) return <Linha tom="alerta">Entrou {formatCurrency(sobra)} a mais do que você lançou. Pode ser venda esquecida ou troco.</Linha>;
  if (!pedindo) return null;
  const botao = "h-11 px-3 rounded-lg text-[13px] whitespace-nowrap font-semibold active:scale-[0.98] transition-transform";
  return (
    <div className="space-y-2 px-1">
      <Linha tom="alerta">{soDinheiro ? "Ponha quanto foi em dinheiro antes de fechar." : `Falta dizer como você recebeu ${formatCurrency(falta)}.`}</Linha>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onNada} className={`${botao} bg-muted text-foreground`}>{soDinheiro ? "Não teve dinheiro" : "Não me pagaram o resto"}</button>
        <button type="button" onClick={onDepois} className={`${botao} !px-1 text-muted-foreground`}>Deixar pra depois</button>
      </div>
    </div>
  );
}
