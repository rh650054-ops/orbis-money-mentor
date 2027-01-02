/* Carga do dia — the price of 1 and the combos ("2 un R$ 35"), editable. For one product or for a
   group that sells at the same price (then the change is for all of them). */
import { useState } from "react";
import { PrecoBox, plural } from "./carga-campos";

export function CargaPrecos({ nome, preco, faixas, onPreco, onFaixa }: {
  nome: string | null; preco: number; faixas: { qty: number; price: number }[]; onPreco: (n: number) => void; onFaixa: (qty: number, price: number) => void;
}) {
  const [abrindo, setAbrindo] = useState<number | null>(null);
  const proxima = (faixas.length ? Math.max(...faixas.map((f) => f.qty)) : 1) + 1;
  const rotulo = (q: number) => nome ? `${q} ${q > 1 ? plural(nome) : nome}` : `${q} un`;
  return (
    <div className="flex gap-2 mt-3">
      <PrecoBox rotulo={rotulo(1)} valor={preco} onCommit={onPreco} />
      {faixas.map((f) => <PrecoBox key={f.qty} rotulo={rotulo(f.qty)} valor={f.price} destaque onCommit={(n) => onFaixa(f.qty, n)} onRemover={() => onFaixa(f.qty, 0)} />)}
      {abrindo ? (
        <PrecoBox rotulo={rotulo(abrindo)} valor={0} destaque autoFocus onCommit={(n) => { if (n > 0) onFaixa(abrindo, n); setAbrindo(null); }} onRemover={() => setAbrindo(null)} />
      ) : faixas.length < 3 ? (
        <button type="button" onClick={() => setAbrindo(proxima)} className="rounded-[13px] border border-dashed px-2.5 text-[12px] font-bold shrink-0"
          style={{ borderColor: "rgba(245,184,0,.32)", color: "var(--orbis-gold)", flex: faixas.length ? ".55" : "1" }}>{faixas.length ? `+ ${proxima}` : "+ combo"}</button>
      ) : null}
    </div>
  );
}
