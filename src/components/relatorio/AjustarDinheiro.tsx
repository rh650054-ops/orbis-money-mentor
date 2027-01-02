import { useState } from "react";
import { Check, Loader2, PencilLine, X } from "lucide-react";
import { useToast } from "@/shared/hooks/use-toast";
import { formatCurrency } from "@/shared/lib/utils";
import { MoneyInput } from "@/shared/ui/money-input";
import { salvarDinheiroDoDia } from "./salvar-dinheiro-do-dia";

/**
 * Cash ("Dinheiro") of one day, editable in place (Mohamed 21/10). The bank never sees
 * cash, so even with Open Finance the seller must be able to fix it. Pix/card shown stay as
 * they are (the bank owns them). "Vendeu" is kept: the cash comes out of what was
 * launched as Pix/card, then out of "falta cair" (see ajustar-dinheiro-conta.ts).
 * After saving, the bank reconciliation runs again so Pix/calote stay coherent, and
 * the ranking revenue is re-synced.
 */
export function AjustarDinheiro({ userId, date, valor, onSaved }: { userId: string; date: string; valor: number; onSaved: () => void }) {
  const { toast } = useToast();
  const [editando, setEditando] = useState(false);
  const [novo, setNovo] = useState(valor);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    setSalvando(true);
    try {
      const c = await salvarDinheiroDoDia(userId, date, novo);
      if (c.acimaDoVendido > 0) {
        // a cash adjustment never creates a sale (04/12): nothing is written
        toast({ title: "Dinheiro maior que o vendido no dia", description: `Passou ${formatCurrency(c.acimaDoVendido)} do que foi vendido. Se foi venda, registre como venda.`, variant: "destructive" });
        return;
      }
      toast({ title: "Dinheiro ajustado ✓", description: formatCurrency(novo) });
      setEditando(false);
      onSaved();
    } catch {
      toast({ title: "Não consegui salvar", description: "Tente de novo.", variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  if (!editando) {
    return (
      <button type="button" onClick={() => { setNovo(valor); setEditando(true); }}
        className="orbis-press w-full rounded-lg border border-primary/40 bg-primary/10 px-2 py-1.5 text-left">
        <p className="flex items-center justify-between text-[10px] text-muted-foreground">💵 Dinheiro <PencilLine className="h-3 w-3 text-primary" /></p>
        <p className="text-[13px] font-semibold tabular-nums">{formatCurrency(valor)}</p>
        <p className="text-[9.5px] font-bold text-primary">toque p/ ajustar</p>
      </button>
    );
  }
  return (
    <div className="col-span-3 flex items-center gap-1.5 rounded-lg border border-primary/50 bg-primary/10 p-1.5">
      <span className="shrink-0 pl-1 text-[11px] font-semibold">💵 Dinheiro</span>
      <MoneyInput value={novo} onChange={setNovo} autoFocus className="h-9 min-w-0 flex-1 text-[14px]" />
      <button type="button" onClick={() => setEditando(false)} disabled={salvando} aria-label="Cancelar" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground">
        <X className="h-4 w-4" />
      </button>
      <button type="button" onClick={() => void salvar()} disabled={salvando} aria-label="Salvar dinheiro" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
      </button>
    </div>
  );
}
