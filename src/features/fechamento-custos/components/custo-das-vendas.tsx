/* Fechamento, step 1 (30/11/2026, released accounts): the cost of the goods sold. The cost the
   sales already registered is locked; "Quantas sobraram?" (Carga do dia, with losses and gifts
   apart) or "Quantas vendeu?" (no Carga) completes only what is missing; without a Carga the seller
   picks ONE way: by product, the cost of what was sold, or the merchandise bought. */
import { Lock, ShoppingCart } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import type { FechamentoCustos } from "../api/fechamento-custos-schema";
import { faltamResponder, metodoDe, type Metodo, type Respostas } from "../lib/previa";
import { CampoValor, ItemQuantidade } from "./custo-linhas";

interface Props { e: FechamentoCustos; r: Respostas; onChange: (r: Respostas) => void }

const SELO = { calculado: ["Calculado", "var(--orbis-ok)"], estimado: ["Estimado", "var(--orbis-gold)"], incompleto: ["Incompleto", "var(--orbis-fg-3)"] } as const;
const METODOS: { id: Metodo; rotulo: string }[] = [
  { id: "quantidade", rotulo: "Por produto" }, { id: "custo_manual", rotulo: "Custo do que vendi" }, { id: "gasto_mercadoria", rotulo: "Gasto com mercadoria" },
];

export function CustoDasVendas({ e, r, onChange }: Props) {
  const metodo = metodoDe(e, r);
  const faltam = faltamResponder(e, r);
  const opcoes = METODOS.filter((m) => m.id !== "gasto_mercadoria" || e.cmv_vendas <= 0);
  const [selo, cor] = SELO[e.selo];
  return (
    <div className="rounded-[16px] border overflow-hidden mt-[18px]" style={{ borderColor: "var(--orbis-line)", background: "var(--orbis-surf)" }}>
      <div className="flex items-center gap-3 px-4 h-[64px]">
        <span className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0" style={{ background: "rgba(245,184,0,.09)", color: "var(--orbis-gold)" }}><ShoppingCart className="w-[17px] h-[17px]" strokeWidth={2.1} /></span>
        <span className="flex-1 min-w-0">
          <b className="block text-[14.5px] font-semibold">Custo das vendas</b>
          <small className="block text-[11.5px] truncate" style={{ color: e.cmv_vendas > 0 ? "var(--orbis-ok)" : "var(--orbis-fg-3)" }}>
            {e.cmv_vendas > 0 ? "das vendas com produto · automático" : "nenhuma venda com produto"}
          </small>
        </span>
        <span className="orbis-num text-[15px] font-bold flex items-center gap-1.5">{formatCurrency(e.cmv_vendas)}<Lock className="w-3.5 h-3.5" style={{ color: "var(--orbis-fg-3)" }} aria-label="calculado pelas vendas" /></span>
      </div>

      {e.precisa_perguntar && (
        <>
          {!e.tem_carga && (
            <div className="px-4 pt-3.5 pb-1" style={{ borderTop: "1px solid var(--orbis-line)" }}>
              <small className="block text-[12px] mb-2" style={{ color: "var(--orbis-fg-2)" }}>Teve venda sem custo. Como você quer completar?</small>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Como completar o custo">
                {opcoes.map((m) => (
                  <button key={m.id} type="button" role="radio" aria-checked={metodo === m.id} onClick={() => onChange({ ...r, metodo: m.id, valor: null })}
                    className="h-9 px-3 rounded-full text-[12.5px] font-semibold"
                    style={metodo === m.id ? { border: "1px solid var(--orbis-gold)", background: "rgba(245,184,0,.12)", color: "var(--orbis-gold)" } : { border: "1px solid rgba(255,255,255,.12)", color: "var(--orbis-fg-2)" }}>
                    {m.rotulo}
                  </button>
                ))}
              </div>
            </div>
          )}
          {metodo === "quantidade" && e.itens.map((it) => <ItemQuantidade key={it.product_id} it={it} r={r} onChange={onChange} />)}
          {metodo === "quantidade" && !e.tem_carga && (
            <label className="flex items-center gap-2.5 px-4 py-3 text-[13px]" style={{ borderTop: "1px solid var(--orbis-line)", color: "var(--orbis-fg-2)" }}>
              <input type="checkbox" checked={r.todos ?? e.todos_informados} onChange={(ev) => onChange({ ...r, todos: ev.target.checked })} className="w-5 h-5" style={{ accentColor: "var(--orbis-gold)" }} />
              Esses foram todos os produtos que vendi hoje
            </label>
          )}
          {metodo === "custo_manual" && <CampoValor titulo="Custo do que vendi sem custo" sub="o que custou a mercadoria dessas vendas" valor={r.valor ?? e.custo_manual} onChange={(v) => onChange({ ...r, valor: v })} />}
          {metodo === "gasto_mercadoria" && <CampoValor titulo="Gasto com mercadoria" sub="estimativa, se não sabe o custo" valor={r.valor ?? e.gasto_mercadoria} onChange={(v) => onChange({ ...r, valor: v })} />}
        </>
      )}

      <div className="flex items-center justify-between gap-2 px-4 py-2.5" style={{ borderTop: "1px solid var(--orbis-line)" }}>
        <small className="text-[11.5px] min-w-0" style={{ color: "var(--orbis-fg-3)" }}>
          {faltam.length > 0 ? `Falta responder: ${faltam.map((it) => it.nome).join(", ")}` : e.precisa_perguntar ? "Salva ao confirmar o fechamento" : "Todas as vendas já têm custo"}
        </small>
        <span className="text-[10.5px] font-black uppercase tracking-[.1em] rounded-full px-2 py-0.5 shrink-0" style={{ color: cor, background: "rgba(255,255,255,.06)" }}>{selo}</span>
      </div>
    </div>
  );
}
