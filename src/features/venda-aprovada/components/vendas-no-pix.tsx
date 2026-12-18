/* The Foco's "Vendas no Pix" line (TEST): how many Pix sales are noted and how many the bank has
 * approved, opening into the list. Sits under the "Caiu na conta" line. Mounted only with the
 * test switch on (lib/flag.ts). */
import { useState } from "react";
import { Check, ChevronDown, Clock } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { useVendaAprovada } from "../hooks/use-venda-aprovada";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Inside the tap: the phone only asks for notification permission from a gesture. */
function pedirNotificacao() {
  try { if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission(); }
  catch { /* not available */ }
}

interface Props { userId: string; sessionSales: readonly unknown[]; temBanco: boolean }

export function VendasNoPix({ userId, sessionSales, temBanco }: Props) {
  const { lista, simular } = useVendaAprovada(userId, sessionSales, true);
  const [aberto, setAberto] = useState(false);
  if (lista.length === 0) return null;
  const ok = lista.filter((v) => v.aprovada).length;
  const espera = lista.length - ok;
  return (
    <div className="w-full flex flex-col items-center -mt-1" data-testid="vendas-no-pix">
      <button type="button" onClick={() => { pedirNotificacao(); setAberto((a) => !a); }}
        className="inline-flex items-center gap-2 h-7 px-3 rounded-full border border-border/60 text-[10px] font-mono uppercase tracking-[0.14em] text-muted-foreground active:scale-[.97]">
        <span className="text-success/90">{ok} aprovada{ok === 1 ? "" : "s"}</span>
        <span>·</span>
        <span className="text-primary/90">{espera} anotada{espera === 1 ? "" : "s"}</span>
        <ChevronDown className={`w-3 h-3 transition-transform ${aberto ? "rotate-180" : ""}`} />
      </button>
      {aberto && (
        <div className="mt-2 w-full max-w-md rounded-2xl border border-border/60 bg-card/60 px-3 py-2">
          {[...lista].reverse().slice(0, 12).map((v) => (
            <div key={v.id} className="flex items-center justify-between py-1.5 text-[13px]">
              <span className="tabular-nums text-muted-foreground">{hora(v.em)}</span>
              <b className="tabular-nums">{formatCurrency(v.valor)}</b>
              {v.aprovada
                ? <span className="inline-flex items-center gap-1 text-[11px] font-bold text-success"><Check className="w-3.5 h-3.5" />Aprovada</span>
                : <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary"><Clock className="w-3.5 h-3.5" />Anotada</span>}
            </div>
          ))}
          <p className="mt-1 text-[10.5px] leading-snug text-muted-foreground/70">
            {temBanco
              ? "Aprovada = caiu no banco um Pix do mesmo valor depois da venda. O banco é lido mais ou menos a cada 40 min."
              : "Sem banco ligado: a venda fica anotada até você ligar o banco."}
          </p>
          {espera > 0 && (
            <button type="button" onClick={simular} className="mt-2 w-full h-8 rounded-xl border border-dashed border-primary/40 text-[11px] font-bold text-primary">
              Teste: simular o Pix caindo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
