/* The closing of who has no bank connected, when VANT Quick registered sales with no form. */
import { formatCurrency } from "@/shared/lib/utils";
import { contaDasFormas, type Formas } from "../lib/conta";
import { CamposFormas } from "./campos-formas";

interface Props {
  vendeu: number;
  formas: Formas;
  /** some sales already had the form chosen in the app: they come filled */
  preenchido: boolean;
  /** he has a bank, but it was not read today */
  bancoSemLeitura: boolean;
  /** "Finalizar dia" was tapped with something still to say */
  pedindo: boolean;
  /** he already said the rest was not paid */
  naoPagaram: boolean;
  onFormas: (f: Formas) => void;
  onNaoPagaram: () => void;
  onDepois: () => void;
}

export function PassoFormas({ vendeu, formas, preenchido, bancoSemLeitura, pedindo, naoPagaram, onFormas, onNaoPagaram, onDepois }: Props) {
  const { falta } = contaDasFormas(vendeu, formas);
  const botao = "h-11 px-3 rounded-lg text-[13px] whitespace-nowrap font-semibold active:scale-[0.98] transition-transform";
  return (
    <div id="passo-dinheiro" className={`rounded-xl bg-card border px-3.5 py-3.5 space-y-3 scroll-mt-24 ${pedindo ? "border-primary" : "border-primary/45"}`}>
      <div>
        <p className="text-[15px] font-bold text-foreground leading-snug">Como você recebeu os {formatCurrency(vendeu)}?</p>
        {(bancoSemLeitura || preenchido) && (
          <p className="text-xs text-muted-foreground mt-0.5">{bancoSemLeitura ? "Seu banco não foi lido hoje, então ponha você mesmo." : "O que você marcou no app já está aqui. Pode mudar."}</p>
        )}
      </div>
      <CamposFormas vendeu={vendeu} formas={formas} onFormas={onFormas} />
      {pedindo && falta > 0 && !naoPagaram && (
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onNaoPagaram} className={`${botao} bg-muted text-foreground`}>Não me pagaram o resto</button>
          <button type="button" onClick={onDepois} className={`${botao} !px-1 text-muted-foreground`}>Deixar pra depois</button>
        </div>
      )}
    </div>
  );
}
