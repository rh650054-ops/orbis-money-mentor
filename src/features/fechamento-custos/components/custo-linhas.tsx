/* The lines of the close's cost: one product (sobraram / perdas, or vendidas) and a money field. */
import { useState } from "react";
import { Minus, Package, Plus } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import type { ItemCusto } from "../api/fechamento-custos-schema";
import { complementoDe, sobrouSugerido, vendidasDe, type Respostas } from "../lib/previa";

const LINHA = { borderTop: "1px solid var(--orbis-line)" };
const num = (t: string) => { const v = Number(t.replace(/\./g, "").replace(",", ".")); return Number.isFinite(v) && v > 0 ? v : 0; };

function Passo({ valor, rotulo, onMudar, max }: { valor: number; rotulo: string; onMudar: (v: number) => void; max: number }) {
  const cls = "w-11 h-11 rounded-[12px] border flex items-center justify-center active:scale-95";
  const ir = (v: number) => onMudar(Math.min(max, Math.max(0, v)));
  return (
    <span className="flex items-center gap-2 shrink-0">
      <button type="button" aria-label={`${rotulo}: um a menos`} onClick={() => ir(valor - 1)} className={cls} style={{ borderColor: "rgba(255,255,255,.12)" }}><Minus className="w-4 h-4" /></button>
      <b className="orbis-num w-8 text-center text-[19px] font-extrabold">{valor}</b>
      <button type="button" aria-label={`${rotulo}: um a mais`} onClick={() => ir(valor + 1)} className={cls} style={{ borderColor: "rgba(255,255,255,.12)" }}><Plus className="w-4 h-4" /></button>
    </span>
  );
}

export function ItemQuantidade({ it, r, onChange }: { it: ItemCusto; r: Respostas; onChange: (r: Respostas) => void }) {
  const carga = it.levou != null;
  const id = it.product_id;
  const levou = it.levou ?? 0;
  const perdas = r.perdas[id] ?? it.confirmado?.perdas ?? 0;
  const [verPerdas, setVerPerdas] = useState(perdas > 0);
  const sobr = r.sobraram[id] ?? sobrouSugerido(it);
  const atual = carga ? sobr : r.vendidas[id] ?? it.confirmado?.vendidas ?? 0;
  const v = vendidasDe(it, r);
  const semProduto = v == null ? null : Math.max(0, v - it.vendidas_com_produto);
  const custo = it.custo_unitario ?? 0;
  const origem = custo <= 0 ? "sem custo cadastrado" : it.origem_custo === "receita" ? "custo previsto pela receita · estimado" : null;
  const mudar = (q: number) => onChange(carga ? { ...r, sobraram: { ...r.sobraram, [id]: q } } : { ...r, vendidas: { ...r.vendidas, [id]: q } });
  return (
    <div className="px-4 py-3.5 flex flex-col gap-2.5" style={LINHA}>
      <div className="flex items-center justify-between flex-wrap gap-2.5">
        <span className="min-w-0 flex-1 basis-[140px]">
          <b className="block text-[14.5px] font-semibold">{carga ? "Quantas sobraram?" : "Quantas vendeu?"}</b>
          <small className="block text-[11.5px]" style={{ color: "var(--orbis-fg-3)" }}>{it.nome}{carga ? ` · levou ${levou}` : ""}</small>
        </span>
        <Passo valor={atual} rotulo={it.nome} onMudar={mudar} max={carga ? Math.max(0, levou - perdas) : 9999} />
      </div>
      {carga && (
        <div className="flex flex-wrap gap-2">
          {atual > 0 && <button type="button" onClick={() => mudar(0)} className="text-[12px] font-semibold h-8 px-3 rounded-full" style={{ border: "1px solid rgba(245,184,0,.3)", color: "var(--orbis-gold)" }}>Não sobrou nenhuma</button>}
          {!verPerdas && <button type="button" onClick={() => setVerPerdas(true)} className="text-[12px] font-semibold h-8 px-3 rounded-full" style={{ border: "1px solid rgba(255,255,255,.12)", color: "var(--orbis-fg-2)" }}>Perdeu ou deu de brinde?</button>}
        </div>
      )}
      {carga && verPerdas && (
        <div className="flex items-center justify-between gap-2.5">
          <small className="text-[12.5px]" style={{ color: "var(--orbis-fg-2)" }}>Perdeu ou deu de brinde<br /><span style={{ color: "var(--orbis-fg-3)" }}>não conta como vendida</span></small>
          <Passo valor={perdas} rotulo={`${it.nome} perdas`} onMudar={(q) => onChange({ ...r, perdas: { ...r.perdas, [id]: q }, sobraram: { ...r.sobraram, [id]: Math.min(sobr, levou - q) } })} max={levou} />
        </div>
      )}
      {semProduto != null && (
        <div className="flex items-center justify-between rounded-[12px] px-3 py-2.5" style={{ background: "rgba(0,0,0,.35)" }}>
          <span className="text-[12.5px]" style={{ color: "var(--orbis-fg-2)" }}>{semProduto} sem produto × {formatCurrency(custo)}</span>
          <b className="orbis-num text-[15px] font-bold">+ {formatCurrency(complementoDe(it, r))}</b>
        </div>
      )}
      {origem && <small className="text-[11.5px]" style={{ color: custo <= 0 ? "var(--orbis-custo)" : "var(--orbis-fg-3)" }}>{origem}</small>}
    </div>
  );
}

export function CampoValor({ titulo, sub, valor, onChange }: { titulo: string; sub: string; valor: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex items-center gap-3 px-4 h-[64px]" style={LINHA}>
      <span className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0" style={{ background: "rgba(245,184,0,.09)", color: "var(--orbis-gold)" }}><Package className="w-[17px] h-[17px]" strokeWidth={2.1} /></span>
      <span className="flex-1 min-w-0"><b className="block text-[14.5px] font-semibold truncate">{titulo}</b><small className="block text-[11.5px] truncate" style={{ color: "var(--orbis-fg-3)" }}>{sub}</small></span>
      <label className="inline-flex items-center gap-1 rounded-[12px] px-2.5 h-10 w-[96px] shrink-0" style={{ border: "1px solid rgba(255,255,255,.12)" }}>
        <small className="text-[12px]" style={{ color: "var(--orbis-fg-3)" }}>R$</small>
        <input aria-label={titulo} inputMode="decimal" placeholder="0,00" defaultValue={valor ? String(valor).replace(".", ",") : ""}
          onChange={(ev) => onChange(ev.target.value.trim() ? num(ev.target.value) : 0)} className="orbis-num w-full bg-transparent outline-none text-[15px] font-bold" />
      </label>
    </div>
  );
}
