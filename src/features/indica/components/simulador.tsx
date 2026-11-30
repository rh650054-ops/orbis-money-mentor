import { useState } from "react";
import { formatCurrency, cn } from "@/shared/lib/utils";
import { PLANOS_SIM, comissaoPorIndicacao, simular, type PlanoSim } from "../lib/simulador";
import type { Precos } from "../types";

/** Current commercial prices; no button to subscribe (fine for the stores). */
export function Simulador({ precos, pct }: { precos: Precos; pct: number }) {
  const [qtd, setQtd] = useState(10);
  const [plano, setPlano] = useState<PlanoSim>("pro_mensal");
  const botao = "w-11 h-11 rounded-xl border border-border text-xl";
  return (
    <section aria-label="Simulador" className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <span className="text-[11px] font-extrabold tracking-[0.12em] text-muted-foreground">SIMULADOR</span>
      <div className="flex items-center justify-between">
        <span className="text-[14.5px]">Se você indicar</span>
        <span className="flex items-center gap-2">
          <button type="button" aria-label="Menos" className={botao} onClick={() => setQtd((q) => Math.max(1, q - 1))}>−</button>
          <b className="w-9 text-center text-xl tabular-nums" aria-live="polite">{qtd}</b>
          <button type="button" aria-label="Mais" className={botao} onClick={() => setQtd((q) => Math.min(999, q + 1))}>+</button>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {PLANOS_SIM.map((pl) => (
          <button key={pl.id} type="button" onClick={() => setPlano(pl.id)} aria-pressed={plano === pl.id}
            className={cn("h-10 rounded-[10px] text-[13px] font-bold border", plano === pl.id ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground")}>
            {pl.nome}
          </button>
        ))}
      </div>
      <div className="rounded-xl bg-background p-3.5 flex justify-between items-baseline">
        <span className="text-[13px] text-muted-foreground">{qtd} × {formatCurrency(comissaoPorIndicacao(precos, plano, pct))}</span>
        <b className="text-[26px] text-primary tabular-nums">{formatCurrency(simular(precos, plano, pct, qtd))}</b>
      </div>
      <p className="text-[11.5px] text-muted-foreground">
        {pct}% do primeiro pagamento, pelos preços atuais de cada plano. Descontos e cupons reduzem a comissão. É uma simulação, não uma promessa de ganho.
      </p>
    </section>
  );
}
