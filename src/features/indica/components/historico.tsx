import { formatCurrency, cn } from "@/shared/lib/utils";
import { COR_DO_TOM, ESTADO, ESTADO_SAQUE } from "../lib/estados";
import type { Comissao, PainelParticipante } from "../types";

function detalhe(c: Comissao): string {
  if (c.estado === "pendente" && c.libera_em) return `${c.plano ?? "Assinatura"} · libera em ${c.libera_em}`;
  if (c.estado === "em_analise") return c.origem === "apple" ? `${c.plano ?? "Assinatura"} · pelo iPhone` : `${c.plano ?? "Assinatura"} · parcelado`;
  if (c.estado === "estorno") return "Reembolso depois do saque";
  return `${c.plano ?? "Assinatura"} · ${c.data ?? ""}`;
}

const linha = "flex justify-between items-center py-2.5 border-b border-border last:border-0";
const titulo = "text-[11px] font-extrabold tracking-[0.12em] text-muted-foreground";

export function Historico({ p }: { p: PainelParticipante }) {
  const vazio = p.comissoes.length === 0 && p.indicados.length === 0;
  return (
    <section aria-label="Histórico" className="rounded-2xl border border-border bg-card p-4">
      <span className={titulo}>COMISSÕES E INDICAÇÕES</span>
      {vazio && <p className="text-[13px] text-muted-foreground mt-2">Quando alguém criar a conta pelo seu link, aparece aqui.</p>}
      <div className="mt-1.5">
        {p.comissoes.map((c) => {
          const e = ESTADO[c.estado];
          return (
            <div key={c.id} className={linha}>
              <span><b className="block text-sm font-semibold">{c.cliente}</b><span className="text-xs text-muted-foreground">{detalhe(c)}</span></span>
              <span className="text-right">
                <b className={cn("block text-sm tabular-nums", e.risca && "line-through text-muted-foreground")}>{c.estado === "em_analise" && c.valor === 0 ? "—" : formatCurrency(c.valor)}</b>
                <span className={cn("text-[11px] font-bold", COR_DO_TOM[e.tom])}>{e.rotulo}</span>
              </span>
            </div>
          );
        })}
        {p.indicados.map((i, n) => (
          <div key={`i${n}`} className={linha}>
            <span><b className="block text-sm font-semibold">{i.cliente}</b><span className="text-xs text-muted-foreground">{i.estado === "em_teste" ? "Em teste grátis" : `Criou a conta${i.desde ? ` em ${i.desde}` : ""}`}</span></span>
            <span className="text-[11px] font-bold text-muted-foreground">{i.estado === "em_teste" ? "Em teste" : "Cadastro"}</span>
          </div>
        ))}
      </div>
      <span className={cn(titulo, "block mt-4 mb-1.5")}>SAQUES</span>
      {p.saques.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Nenhum saque ainda. O primeiro fica disponível quando o saldo chegar a {formatCurrency(p.saque_minimo)}.</p>
      ) : p.saques.map((s) => (
        <div key={s.id} className={linha}>
          <span><b className="block text-sm font-semibold">{formatCurrency(s.valor)}</b><span className="text-xs text-muted-foreground">{s.pedido_em} · Pix {s.pix}{s.pagar_em && (s.estado === "solicitado" || s.estado === "aprovado") ? ` · pago em ${s.pagar_em}` : ""}</span></span>
          <span className="text-right">
            <span className={cn("block text-[11px] font-bold", s.estado === "pago" ? "text-success" : s.estado === "recusado" ? "text-destructive" : "text-primary")}>{ESTADO_SAQUE[s.estado]}</span>
            {s.comprovante && <a href={s.comprovante} target="_blank" rel="noopener noreferrer" className="text-[11px] text-primary underline">comprovante</a>}
            {s.estado === "recusado" && s.motivo && <span className="block text-[11px] text-muted-foreground">{s.motivo}</span>}
          </span>
        </div>
      ))}
    </section>
  );
}
