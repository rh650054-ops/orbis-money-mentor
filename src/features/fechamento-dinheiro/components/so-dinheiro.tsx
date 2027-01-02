/* The cash alone, for a day the bank already read. */
import { useState } from "react";
import { MoneyInput } from "@/shared/ui/money-input";

export function SoDinheiro({ vendeu, salvando, onSalvar }: { vendeu: number; salvando: boolean; onSalvar: (v: number) => void }) {
  const [valor, setValor] = useState(0);
  const passou = valor > vendeu + 0.004;
  return (
    <>
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
          <MoneyInput value={valor} onChange={setValor} placeholder="0,00" className="h-12 pl-10 text-right text-lg font-black tabular-nums" />
        </div>
        <button type="button" disabled={salvando || passou} onClick={() => onSalvar(valor)}
          className="h-12 px-5 rounded-xl text-sm font-bold shrink-0 disabled:opacity-50 active:scale-[0.98] transition-transform" style={valor > 0 ? { background: "var(--orbis-gold)", color: "#1A1200" } : { border: "1px solid var(--orbis-line)", color: "var(--orbis-fg-2)" }}>
          {salvando ? "Salvando" : valor > 0 ? "Salvar" : "Foi zero"}
        </button>
      </div>
      {passou && <p role="status" className="text-[13px] text-warning">É mais do que você vendeu nesse dia. Confira o valor.</p>}
    </>
  );
}
