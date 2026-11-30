/* Fechamento, step 1 (30/11/2026, released accounts): the cost of the goods sold. The cost the
   sales already registered is shown locked; "Quantas sobraram?" (Carga do dia) or "Quantas
   vendeu?" (no Carga) completes only what is missing; a seller without products informs the cost
   or the merchandise bought. Same look as the other lines of the close. */
import { Lock, Minus, Package, Plus, ShoppingCart } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import type { FechamentoCustos, ItemCusto } from "../api/fechamento-custos-schema";
import { complementoDe, sobrouSugerido, vendidasDe, type Respostas } from "../lib/previa";

interface Props { e: FechamentoCustos; r: Respostas; onChange: (r: Respostas) => void }

const ICONE = { background: "rgba(245,184,0,.09)", color: "var(--orbis-gold)" };
const LINHA = { borderTop: "1px solid var(--orbis-line)" };
const num = (t: string) => { const v = Number(t.replace(/\./g, "").replace(",", ".")); return Number.isFinite(v) && v > 0 ? v : 0; };

function Passo({ valor, rotulo, onMenos, onMais }: { valor: number; rotulo: string; onMenos: () => void; onMais: () => void }) {
  const cls = "w-11 h-11 rounded-[12px] border flex items-center justify-center active:scale-95";
  return (
    <span className="flex items-center gap-2 shrink-0">
      <button type="button" aria-label={`${rotulo}: um a menos`} onClick={onMenos} className={cls} style={{ borderColor: "rgba(255,255,255,.12)" }}><Minus className="w-4 h-4" /></button>
      <b className="orbis-num w-8 text-center text-[19px] font-extrabold">{valor}</b>
      <button type="button" aria-label={`${rotulo}: um a mais`} onClick={onMais} className={cls} style={{ borderColor: "rgba(255,255,255,.12)" }}><Plus className="w-4 h-4" /></button>
    </span>
  );
}

function Item({ it, r, onChange }: { it: ItemCusto; r: Respostas; onChange: (r: Respostas) => void }) {
  const carga = it.levou != null;
  const v = vendidasDe(it, r);
  const comp = complementoDe(it, r);
  const atual = carga ? r.sobraram[it.product_id] ?? sobrouSugerido(it) : r.vendidas[it.product_id] ?? it.confirmado?.vendidas ?? 0;
  const max = carga ? (it.levou ?? 0) : 9999;
  const mudar = (q: number) => {
    const k = Math.min(max, Math.max(0, q));
    onChange(carga ? { ...r, sobraram: { ...r.sobraram, [it.product_id]: k } } : { ...r, vendidas: { ...r.vendidas, [it.product_id]: k } });
  };
  const semProduto = v == null ? null : Math.max(0, v - it.vendidas_com_produto);
  return (
    <div className="px-4 py-3.5 flex flex-col gap-2.5" style={LINHA}>
      <div className="flex items-center justify-between flex-wrap gap-2.5">
        <span className="min-w-0 flex-1 basis-[140px]">
          <b className="block text-[14.5px] font-semibold">{carga ? "Quantas sobraram?" : "Quantas vendeu?"}</b>
          <small className="block text-[11.5px]" style={{ color: "var(--orbis-fg-3)" }}>{it.nome}{carga ? ` · levou ${it.levou}` : ""}</small>
        </span>
        <Passo valor={atual} rotulo={it.nome} onMenos={() => mudar(atual - 1)} onMais={() => mudar(atual + 1)} />
      </div>
      {carga && atual > 0 && (
        <button type="button" onClick={() => mudar(0)} className="self-start text-[12px] font-semibold h-8 px-3 rounded-full" style={{ border: "1px solid rgba(245,184,0,.3)", color: "var(--orbis-gold)" }}>
          Não sobrou nenhuma
        </button>
      )}
      {semProduto != null && (
        <div className="flex items-center justify-between rounded-[12px] px-3 py-2.5" style={{ background: "rgba(0,0,0,.35)" }}>
          <span className="text-[12.5px]" style={{ color: "var(--orbis-fg-2)" }}>{semProduto} sem produto × {formatCurrency(it.custo_unitario ?? 0)}</span>
          <b className="orbis-num text-[15px] font-bold">+ {formatCurrency(comp)}</b>
        </div>
      )}
    </div>
  );
}

function CampoLinha({ titulo, sub, valor, onChange }: { titulo: string; sub: string; valor: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex items-center gap-3 px-4 h-[64px]" style={LINHA}>
      <span className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0" style={ICONE}><Package className="w-[17px] h-[17px]" strokeWidth={2.1} /></span>
      <span className="flex-1 min-w-0"><b className="block text-[14.5px] font-semibold truncate">{titulo}</b><small className="block text-[11.5px] truncate" style={{ color: "var(--orbis-fg-3)" }}>{sub}</small></span>
      <label className="inline-flex items-center gap-1 rounded-[12px] px-2.5 h-10 w-[96px] shrink-0" style={{ border: "1px solid rgba(255,255,255,.12)" }}>
        <small className="text-[12px]" style={{ color: "var(--orbis-fg-3)" }}>R$</small>
        <input aria-label={titulo} inputMode="decimal" placeholder="0,00" defaultValue={valor ? String(valor).replace(".", ",") : ""}
          onChange={(ev) => onChange(ev.target.value.trim() ? num(ev.target.value) : 0)} className="orbis-num w-full bg-transparent outline-none text-[15px] font-bold" />
      </label>
    </div>
  );
}

export function CustoDasVendas({ e, r, onChange }: Props) {
  const perguntar = e.precisa_perguntar;
  const semCarga = !e.tem_carga;
  return (
    <div className="rounded-[16px] border overflow-hidden mt-[18px]" style={{ borderColor: "var(--orbis-line)", background: "var(--orbis-surf)" }}>
      <div className="flex items-center gap-3 px-4 h-[64px]">
        <span className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0" style={ICONE}><ShoppingCart className="w-[17px] h-[17px]" strokeWidth={2.1} /></span>
        <span className="flex-1 min-w-0">
          <b className="block text-[14.5px] font-semibold">Custo das vendas</b>
          <small className="block text-[11.5px] truncate" style={{ color: e.cmv_vendas > 0 ? "var(--orbis-ok)" : "var(--orbis-fg-3)" }}>
            {e.cmv_vendas > 0 ? "das vendas com produto · calculado" : "nenhuma venda com produto"}
          </small>
        </span>
        <span className="orbis-num text-[15px] font-bold flex items-center gap-1.5">{formatCurrency(e.cmv_vendas)}<Lock className="w-3.5 h-3.5" style={{ color: "var(--orbis-fg-3)" }} aria-label="calculado pelas vendas" /></span>
      </div>
      {perguntar && e.itens.map((it) => <Item key={it.product_id} it={it} r={r} onChange={onChange} />)}
      {perguntar && semCarga && (
        <>
          <CampoLinha titulo="Custo do que vendi" sub="se você sabe quanto custou" valor={r.manual ?? e.custo_manual} onChange={(v) => onChange({ ...r, manual: v })} />
          <CampoLinha titulo="Gasto com mercadoria" sub="estimativa, se não sabe o custo" valor={r.gasto ?? e.gasto_mercadoria} onChange={(v) => onChange({ ...r, gasto: v })} />
        </>
      )}
    </div>
  );
}
