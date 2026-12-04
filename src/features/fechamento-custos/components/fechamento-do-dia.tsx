/* Fechamento do dia (04/12/2026, Rick): inside the end screen the seller already knows, only for the
   accounts released in the Financial Core. Revenue, cost of the goods sold (known costs come by
   themselves; only what is missing is asked), expenses, profit, margin, and one confirmation.
   An unknown cost is never zero: without it the profit is not shown. */
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import type { FechamentoCustos } from "../api/fechamento-custos-schema";
import { useSalvarFechamentoCustos } from "../api/use-fechamento-custos";
import { useDespesasDoDia } from "../api/use-despesas-do-dia";
import { cobertoNaPrevia, paraSalvar, previaTotal, respondeu, semRespostas, type Respostas } from "../lib/previa";
import { CustoDasVendas } from "./custo-das-vendas";

interface Props {
  e: FechamentoCustos;
  userId: string | undefined;
  /** revenue of the day, tips excluded */
  faturamento: number;
  r?: Respostas;
  onChange?: (r: Respostas) => void;
}

function Linha({ rotulo, valor, cor, forte }: { rotulo: string; valor: string; cor?: string; forte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className={forte ? "text-[14px] font-bold" : "text-[13px]"} style={{ color: forte ? "var(--orbis-fg)" : "var(--orbis-fg-2)" }}>{rotulo}</span>
      <span className={`orbis-num ${forte ? "text-[18px] font-black" : "text-[14px] font-bold"}`} style={{ color: cor }}>{valor}</span>
    </div>
  );
}

/** Saves the answers of the close; null when there is nothing to save. Exported for the end screen. */
export function argsDoFechamento(e: FechamentoCustos, r: Respostas) { return respondeu(r) ? paraSalvar(e, r) : null; }

export function FechamentoDoDia({ e, userId, faturamento, r: rExterno, onChange }: Props) {
  const [rLocal, setRLocal] = useState<Respostas>(semRespostas);
  const r = rExterno ?? rLocal;
  const mudar = onChange ?? setRLocal;
  const despesas = useDespesasDoDia(userId, e.dia);
  const salvar = useSalvarFechamentoCustos();
  const [confirmado, setConfirmado] = useState(false);

  const custo = previaTotal(e, r);
  const desp = despesas.data?.total ?? 0;
  const coberto = cobertoNaPrevia(e, r);
  const lucro = Math.round((faturamento - custo - desp) * 100) / 100;
  const margem = faturamento > 0 ? Math.round((lucro / faturamento) * 100) : null;
  const args = argsDoFechamento(e, r);

  const confirmar = async () => {
    if (args) await salvar.mutateAsync(args);
    setConfirmado(true);
  };

  return (
    <section aria-label="Fechamento do dia" className="rounded-[16px] border px-4 pt-3.5 pb-4" style={{ borderColor: "rgba(245,184,0,.3)", background: "rgba(245,184,0,.05)" }}>
      <p className="text-[10.5px] font-extrabold uppercase tracking-[.14em]" style={{ color: "var(--orbis-gold)" }}>Fechamento do dia</p>
      <Linha rotulo="Faturamento do dia" valor={formatCurrency(faturamento)} />
      <div className="-mx-4 [&>div]:mt-1"><CustoDasVendas e={e} r={r} onChange={(x) => { setConfirmado(false); mudar(x); }} /></div>
      <div className="mt-2">
        <Linha rotulo="Custo dos produtos vendidos" valor={coberto ? `− ${formatCurrency(custo)}` : "falta informar"} cor={coberto ? undefined : "var(--orbis-fg-3)"} />
        <Linha rotulo={`Despesas${despesas.data?.n ? ` (${despesas.data.n})` : ""}`} valor={despesas.isLoading ? "…" : `− ${formatCurrency(desp)}`} />
        <div className="h-px my-1.5" style={{ background: "var(--orbis-line)" }} />
        {coberto
          ? <>
              <Linha forte rotulo="Lucro" valor={formatCurrency(lucro)} cor={lucro < 0 ? "var(--orbis-danger, #FF6B5E)" : "var(--orbis-ok)"} />
              {margem != null && <Linha rotulo="Margem" valor={`${margem}%`} />}
            </>
          : <p className="text-[12.5px] py-1.5" style={{ color: "var(--orbis-fg-2)" }}>Lucro aparece quando o custo de todas as vendas estiver informado.</p>}
      </div>
      <button type="button" onClick={() => void confirmar()} disabled={salvar.isPending || confirmado}
        className="w-full h-12 mt-3 rounded-[14px] font-black text-[14.5px] flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-70"
        style={confirmado ? { background: "transparent", border: "1px solid var(--orbis-ok)", color: "var(--orbis-ok)" } : { background: "var(--orbis-gold)", color: "#1a1305" }}>
        {salvar.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : confirmado ? <><Check className="w-4 h-4" strokeWidth={3} /> Fechamento confirmado</> : "Confirmar fechamento"}
      </button>
      {salvar.isError && <p className="text-[12px] mt-2" style={{ color: "var(--orbis-danger, #FF6B5E)" }}>Não deu pra salvar o custo. Tenta de novo.</p>}
    </section>
  );
}
