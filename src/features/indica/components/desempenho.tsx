import type { PainelParticipante } from "../types";

export function Desempenho({ funil }: { funil: PainelParticipante["funil"] }) {
  const itens = [
    [funil.cliques, "cliques no link"],
    [funil.cadastros, "cadastros"],
    [funil.testes, "testes grátis"],
    [funil.assinantes, "novos assinantes"],
  ] as const;
  return (
    <section aria-label="Conversões" className="rounded-2xl border border-border bg-card p-4">
      <span className="text-[11px] font-extrabold tracking-[0.12em] text-muted-foreground">CONVERSÕES</span>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 mt-3">
        {itens.map(([n, r]) => (
          <div key={r}><div className="text-[22px] font-extrabold tabular-nums">{n}</div><span className="text-xs text-muted-foreground">{r}</span></div>
        ))}
      </div>
    </section>
  );
}
