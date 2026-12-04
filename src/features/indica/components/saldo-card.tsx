import { formatCurrency } from "@/shared/lib/utils";
import { fraseFalta } from "../lib/estados";
import type { PainelParticipante } from "../types";

export function SaldoCard({ p, onSacar }: { p: PainelParticipante; onSacar: () => void }) {
  const { disponivel, pendente, em_processamento } = p.saldo;
  const progresso = Math.max(0, Math.min(100, (disponivel / Math.max(p.saque_minimo, 1)) * 100));
  const falta = fraseFalta(p.falta_para_saque, p.primeiro_saque, formatCurrency);
  return (
    <section aria-label="Saldo" className="rounded-2xl border border-primary/45 bg-[radial-gradient(120%_90%_at_0%_0%,hsl(var(--primary)/0.16),transparent_60%)] p-5 space-y-4">
      <div className="grid grid-cols-[1.25fr_1fr] gap-3 items-end">
        <div>
          <span className="text-[11px] font-extrabold tracking-[0.12em] text-muted-foreground">DISPONÍVEL</span>
          <div className="text-[32px] font-extrabold tabular-nums mt-1">{formatCurrency(disponivel)}</div>
        </div>
        <div className="border-l border-border pl-3">
          <span className="text-[11px] font-extrabold tracking-[0.12em] text-muted-foreground">PENDENTES</span>
          <div className="text-2xl font-extrabold tabular-nums mt-1 text-primary">{formatCurrency(pendente)}</div>
          <span className="text-[11.5px] text-muted-foreground">liberam depois do prazo de reembolso</span>
        </div>
      </div>
      {falta && (
        <div>
          <div className="h-2.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={Math.round(progresso)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary" style={{ width: `${progresso}%` }} />
          </div>
          <div className="flex justify-between mt-2 text-[13px]"><span>{falta}</span><span className="text-muted-foreground">{formatCurrency(p.saque_minimo)}</span></div>
        </div>
      )}
      {em_processamento > 0 && <p className="text-xs text-muted-foreground">{formatCurrency(em_processamento)} no seu saque em andamento.</p>}
      {p.regras.proximo_pagamento && (
        <p className="text-[13px] rounded-xl bg-muted/40 px-3 py-2">
          Próximo pagamento: <b>{p.regras.proximo_pagamento}</b>
          {p.regras.prazo_pedido && <span className="block text-xs text-muted-foreground">Peça o saque até {p.regras.prazo_pedido} para entrar nesse pagamento.</span>}
        </p>
      )}
      <button
        type="button"
        onClick={onSacar}
        disabled={!p.pode_sacar}
        className="w-full h-12 rounded-2xl font-extrabold text-[14.5px] bg-primary text-primary-foreground disabled:bg-muted disabled:text-muted-foreground"
      >
        {p.pode_sacar ? `Solicitar saque de ${formatCurrency(disponivel)}` : `Solicitar saque · a partir de ${formatCurrency(p.saque_minimo)}`}
      </button>
    </section>
  );
}
