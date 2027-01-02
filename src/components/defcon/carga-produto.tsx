/* Carga do dia — one product of the load (moved out of DefconCargaDoDia on 02/01/2027, same card). */
import type { ReactNode } from "react";
import { X } from "lucide-react";
import type { LoadoutItem } from "@/hooks/useDefconLoadout";
import { Stepper } from "./carga-campos";
import { CargaPrecos } from "./carga-precos";

const brl2 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function CargaProduto({ l, custo, preco, faixas, onQtd, onPreco, onFaixa, children }: {
  l: LoadoutItem; custo: number; preco: number; faixas: { qty: number; price: number }[];
  onQtd: (id: string, q: number) => unknown; onPreco: (n: number) => void; onFaixa: (qty: number, price: number) => void; children?: ReactNode;
}) {
  return (
    <div className="rounded-[20px] border mt-2.5 px-4 pt-3.5 pb-3" style={{ borderColor: "rgba(255,255,255,.09)", background: "linear-gradient(180deg,#151515,#0f0f0f)" }}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[17px] font-extrabold truncate tracking-tight">{l.product_name}</p>
          <p className="text-[12px] font-semibold mt-0.5 truncate" style={{ color: "var(--orbis-fg-3)" }}>{custo > 0 ? `custa R$ ${brl2(custo)} cada` : "sem custo cadastrado"}</p>
        </div>
        <Stepper valor={Number(l.qty_initial)} onCommit={(q) => onQtd(l.id, q)} />
      </div>
      {children}
      <CargaPrecos nome={l.product_name} preco={preco} faixas={faixas} onPreco={onPreco} onFaixa={onFaixa} />
      <div className="flex items-start justify-between gap-3 mt-2.5">
        {/* the current DEFCON rule, said plainly (not changed): a combo sale takes N from stock, 1 sale */}
        <p className="text-[11.5px] leading-snug" style={{ color: "var(--orbis-fg-3)" }}>
          {faixas.length
            ? <>Combo {faixas[0]!.qty} por R$ {brl2(faixas[0]!.price)}: no Foco, essa venda baixa <b style={{ color: "#d8d2c4" }}>{faixas[0]!.qty} do estoque</b> e conta como <b style={{ color: "#d8d2c4" }}>1 venda</b>.</>
            : <>Tem combo (ex.: 2 por R$ 35)? Toque em "+ combo".</>}
        </p>
        <button type="button" onClick={() => onQtd(l.id, 0)} className="shrink-0 text-[12px] font-bold inline-flex items-center gap-1" style={{ color: "#E5737F" }}><X className="w-3.5 h-3.5" /> tirar</button>
      </div>
    </div>
  );
}
