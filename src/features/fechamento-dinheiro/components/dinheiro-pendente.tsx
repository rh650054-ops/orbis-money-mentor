/* A day that ended without the cash typed (phone died, left without closing): asked once, on the Foco,
   until it is answered. Without the answer the day would show as money that never came. */
import { useState } from "react";
import { Banknote } from "lucide-react";
import { useToast } from "@/shared/hooks/use-toast";
import { formatCurrency } from "@/shared/lib/utils";
import { MoneyInput } from "@/shared/ui/money-input";
import { useDinheiroPendente, useResponderDinheiro } from "../api/use-dinheiro-pendente";

export function DinheiroPendente({ userId, onSalvo }: { userId: string; onSalvo: () => void }) {
  const { toast } = useToast();
  const { data: dia } = useDinheiroPendente(userId);
  const salvar = useResponderDinheiro(userId);
  const [valor, setValor] = useState(0);
  if (!dia) return null;

  const passou = valor > dia.vendeu + 0.004;
  const quando = new Date(`${dia.dia}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" });
  const enviar = (v: number) => salvar.mutate({ dia: dia.dia, valor: v }, {
    onSuccess: () => { toast({ title: "Dia fechado", description: `${formatCurrency(v)} em dinheiro em ${quando}.` }); setValor(0); onSalvo(); },
    onError: () => toast({ title: "Não consegui salvar", description: "Confira a internet e toque de novo.", variant: "destructive" }),
  });

  return (
    <section aria-label="Dinheiro que faltou informar" className="rounded-[20px] border px-4 py-4 mt-4 space-y-3" style={{ borderColor: "rgba(245,184,0,.45)", background: "var(--orbis-surf)" }}>
      <div className="flex items-start gap-3">
        <Banknote className="w-5 h-5 mt-0.5 shrink-0" style={{ color: "var(--orbis-gold)" }} />
        <div>
          <p className="text-[15px] font-extrabold leading-snug">Quanto foi em dinheiro na {quando}?</p>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--orbis-fg-2)" }}>Você vendeu {formatCurrency(dia.vendeu)} e saiu sem dizer.</p>
        </div>
      </div>
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
          <MoneyInput value={valor} onChange={setValor} placeholder="0,00" className="h-12 pl-10 text-right text-lg font-black tabular-nums" />
        </div>
        <button type="button" disabled={salvar.isPending || passou} onClick={() => enviar(valor)}
          className="h-12 px-5 rounded-xl text-sm font-bold shrink-0 disabled:opacity-50 active:scale-[0.98] transition-transform" style={valor > 0 ? { background: "var(--orbis-gold)", color: "#1A1200" } : { border: "1px solid var(--orbis-line)", color: "var(--orbis-fg-2)" }}>
          {salvar.isPending ? "Salvando" : valor > 0 ? "Salvar" : "Foi zero"}
        </button>
      </div>
      {passou && <p role="status" className="text-[13px] text-warning">É mais do que você vendeu nesse dia. Confira o valor.</p>}
    </section>
  );
}
