/* Morning: how many of each to take, from what really left on the last counted days. */
import { useState } from "react";
import { Loader2, TrendingUp } from "lucide-react";
import { useContagensRecentes } from "../api/use-contagem";
import { sugestaoDeCarga } from "../lib/conta";

export function SugestaoDeCarga({ userId, produtos, carga, onLevar }: {
  userId: string; produtos: { id: string; name: string }[]; carga: { product_id: string; qty_initial: number }[];
  onLevar: (itens: { id: string; qtd: number }[]) => Promise<unknown>;
}) {
  const s = sugestaoDeCarga(useContagensRecentes(userId).data);
  const [indo, setIndo] = useState(false);
  const itens = (s?.itens ?? []).flatMap((i) => { const p = produtos.find((x) => x.id === i.product_id); return p ? [{ id: p.id, nome: p.name, qtd: i.levar }] : []; });
  if (!s || !itens.length || itens.every((i) => Number(carga.find((c) => c.product_id === i.id)?.qty_initial) === i.qtd)) return null;
  const levar = async () => { setIndo(true); try { await onLevar(itens.map(({ id, qtd }) => ({ id, qtd }))); } finally { setIndo(false); } };
  return (
    <div className="rounded-[18px] mt-4 px-4 py-3.5" style={{ border: "1px solid rgba(61,214,140,.35)", background: "rgba(61,214,140,.07)" }}>
      <p className="text-[13px] font-bold flex items-center gap-2" style={{ color: "#3DD68C" }}><TrendingUp className="w-4 h-4" strokeWidth={2.4} /> Pelo que saiu nos últimos {s.dias} dias</p>
      <div className="flex items-end justify-between gap-3 mt-2">
        <ul className="min-w-0">{itens.map((i) => <li key={i.id} className="text-[15px] font-semibold py-0.5"><b className="inline-block min-w-[28px] text-[18px] font-extrabold tabular-nums">{i.qtd}</b> {i.nome}</li>)}</ul>
        <button type="button" disabled={indo} onClick={() => void levar()} className="h-11 px-4 rounded-full text-[13.5px] font-extrabold shrink-0" style={{ background: "#3DD68C", color: "#04210f" }}>{indo ? <Loader2 className="w-4 h-4 animate-spin" /> : "Levar isso"}</button>
      </div>
    </div>
  );
}
