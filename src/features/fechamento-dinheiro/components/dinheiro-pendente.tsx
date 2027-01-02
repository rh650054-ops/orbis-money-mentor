/* A day that ended without saying how it was paid (phone died, left without closing): asked once, on the
   Foco, until it is answered. With the bank reading that day, only the cash; with no bank, the three. */
import { useState } from "react";
import { Banknote } from "lucide-react";
import { useToast } from "@/shared/hooks/use-toast";
import { formatCurrency } from "@/shared/lib/utils";
import { useDinheiroPendente, useResponderDinheiro } from "../api/use-dinheiro-pendente";
import { contaDasFormas, type Formas } from "../lib/conta";
import { CamposFormas } from "./campos-formas";
import { SoDinheiro } from "./so-dinheiro";

export function DinheiroPendente({ userId, onSalvo }: { userId: string; onSalvo: () => void }) {
  const { toast } = useToast();
  const { data: dia } = useDinheiroPendente(userId);
  const salvar = useResponderDinheiro(userId);
  const [digitado, setDigitado] = useState<Formas | null>(null);
  if (!dia) return null;

  const quando = new Date(`${dia.dia}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" });
  const enviar = (valor: number | Formas) => salvar.mutate({ dia: dia.dia, valor }, {
    onSuccess: () => { toast({ title: "Dia fechado", description: `${quando.replace(/^./, (l) => l.toUpperCase())} está certo.` }); setDigitado(null); onSalvo(); },
    onError: () => toast({ title: "Não consegui salvar", description: "Confira a internet e toque de novo.", variant: "destructive" }),
  });
  const formas = digitado ?? dia.marcado;
  const conta = formas && contaDasFormas(dia.vendeu, formas);

  return (
    <section aria-label="Dinheiro que faltou informar" className="rounded-[20px] border px-4 py-4 mt-4 space-y-3" style={{ borderColor: "rgba(245,184,0,.45)", background: "var(--orbis-surf)" }}>
      <div className="flex items-start gap-3">
        <Banknote className="w-5 h-5 mt-0.5 shrink-0" style={{ color: "var(--orbis-gold)" }} />
        <div>
          <p className="text-[15px] font-extrabold leading-snug">{formas ? `Como você recebeu na ${quando}?` : `Quanto foi em dinheiro na ${quando}?`}</p>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--orbis-fg-2)" }}>Você vendeu {formatCurrency(dia.vendeu)} e saiu sem dizer.</p>
        </div>
      </div>
      {formas && conta ? (
        <>
          <CamposFormas vendeu={dia.vendeu} formas={formas} onFormas={setDigitado} />
          <div className="flex gap-2">
            <button type="button" disabled={salvar.isPending || conta.falta > 0 || conta.passou > 0} onClick={() => enviar(formas)}
              className="flex-1 h-12 rounded-xl text-sm font-bold disabled:opacity-50 active:scale-[0.98] transition-transform" style={{ background: "var(--orbis-gold)", color: "#1A1200" }}>{salvar.isPending ? "Salvando" : "Salvar"}</button>
            {conta.falta > 0 && <button type="button" disabled={salvar.isPending} onClick={() => enviar(formas)} className="h-12 px-3 rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform" style={{ border: "1px solid var(--orbis-line)", color: "var(--orbis-fg-2)" }}>Não me pagaram o resto</button>}
          </div>
        </>
      ) : <SoDinheiro vendeu={dia.vendeu} salvando={salvar.isPending} onSalvar={enviar} />}
    </section>
  );
}
