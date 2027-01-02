/* Carga do dia — flavours that sell at the same price and combos (02/01/2027, Rick: "levo vários
   sabores, senão vai ficar um monte de botão"). One card: the prices once, how many of each flavour.
   Nothing is merged in his registration: they stay separate products, each with its stock and cost. */
import { X } from "lucide-react";
import type { LoadoutItem } from "@/hooks/useDefconLoadout";
import { nomeEmComum, saborNoNome } from "@/features/contagem-do-dia";
import { Stepper } from "./carga-campos";
import { CargaPrecos } from "./carga-precos";

const brl2 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function CargaGrupo({ itens, custoDe, preco, faixas, onQtd, onPreco, onFaixa }: {
  itens: LoadoutItem[]; custoDe: (productId: string) => number; preco: number; faixas: { qty: number; price: number }[];
  onQtd: (id: string, q: number) => unknown; onPreco: (n: number) => void; onFaixa: (qty: number, price: number) => void;
}) {
  const comum = nomeEmComum(itens.map((i) => i.product_name));
  const total = itens.reduce((t, i) => t + (Number(i.qty_initial) || 0), 0);
  return (
    <div className="rounded-[20px] border mt-2.5 px-4 pt-3.5 pb-3.5" style={{ borderColor: "rgba(245,184,0,.28)", background: "linear-gradient(180deg,#17150f,#0f0f0f)" }}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[17px] font-extrabold truncate tracking-tight">{comum ?? "Mesmo preço"}</p>
        <span className="text-[13px] font-bold shrink-0 tabular-nums" style={{ color: "var(--orbis-fg-2)" }}>{total} un</span>
      </div>
      <ul className="mt-1.5">
        {itens.map((l, n) => (
          <li key={l.id} className="flex items-center gap-2.5 py-2.5" style={n ? { borderTop: "1px solid rgba(255,255,255,.07)" } : undefined}>
            <span className="flex-1 min-w-0">
              <b className="block text-[15.5px] font-bold truncate">{saborNoNome(l.product_name, comum)}</b>
              <small className="block text-[12px]" style={{ color: "var(--orbis-fg-3)" }}>{custoDe(l.product_id) > 0 ? `custa R$ ${brl2(custoDe(l.product_id))}` : "sem custo"}</small>
            </span>
            <Stepper valor={Number(l.qty_initial)} onCommit={(q) => onQtd(l.id, q)} />
            <button type="button" aria-label={`Tirar ${l.product_name}`} onClick={() => onQtd(l.id, 0)} className="w-9 h-11 -mr-2 flex items-center justify-center shrink-0" style={{ color: "#E5737F" }}><X className="w-4 h-4" /></button>
          </li>
        ))}
      </ul>
      <CargaPrecos nome={null} preco={preco} faixas={faixas} onPreco={onPreco} onFaixa={onFaixa} />
      <p className="text-[12.5px] mt-3 leading-snug" style={{ color: "var(--orbis-fg-2)" }}>Na venda é só <b style={{ color: "#F4F1EA" }}>1 ou {faixas[0]?.qty ?? 2}</b>. O sabor você conta no fim do dia.</p>
    </div>
  );
}
