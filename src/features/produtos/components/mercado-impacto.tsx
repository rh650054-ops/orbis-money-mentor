/* 30/11/2026 (Rick): right after a purchase, what it did to the products: price before and now,
   the change, each product touched with its new unit cost and gross margin. Same look as the
   other cards of "Compra registrada!". Nothing shows when no price changed or the account is not
   released. */
import { TrendingDown, TrendingUp } from "lucide-react";
import { useCompraImpacto } from "../api/use-compra-impacto";
import { reais } from "./campos";

const CARTAO = { background: "#0e0e10", border: "1px solid #26241f" };
const pct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
// a price per g or ml reads as per kg or L
const preco = (v: number | null, unidade: string, pacote: number) => {
  if (v == null) return "—";
  if (pacote > 1) return `${reais(v * pacote)} o pacote`;
  if (unidade === "g" || unidade === "ml") return `${reais(v * 1000)}/${unidade === "g" ? "kg" : "L"}`;
  return reais(v);
};

export function MercadoImpacto({ desde }: { desde: string | null }) {
  const { data } = useCompraImpacto(desde);
  if (!data || data.length === 0) return null;
  return (
    <section className="rounded-[18px] px-4 py-3.5 flex flex-col gap-3" style={{ ...CARTAO, borderColor: "rgba(245,184,0,.35)" }} aria-label="O que essa compra mudou nos seus produtos">
      <span className="text-[10.5px] font-black tracking-[.14em]" style={{ color: "#F5B800" }}>SEUS PRODUTOS MUDARAM DE CUSTO</span>
      {data.map((i) => {
        const sobe = (i.variacao ?? 0) > 0;
        const Seta = sobe ? TrendingUp : TrendingDown;
        return (
          <div key={i.item} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-[13.5px] font-bold">
              <span className="truncate">{i.item}</span>
              <span className="tabular-nums shrink-0 flex items-center gap-1" style={{ color: sobe ? "#FF7A6B" : "#4ADE80" }}>
                <span style={{ color: "#7b766e", textDecoration: "line-through" }}>{preco(i.preco_anterior, i.unidade, i.pacote)}</span>
                {preco(i.preco_novo, i.unidade, i.pacote)}
                {i.variacao != null && <><Seta className="w-3.5 h-3.5" />{sobe ? "+" : ""}{pct(i.variacao)}</>}
              </span>
            </div>
            {i.produtos.map((p) => (
              <div key={p.nome} className="rounded-[12px] px-3 py-2.5 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 items-center" style={{ background: "rgba(255,255,255,.04)" }}>
                <b className="text-[14px] font-extrabold truncate">{p.nome}</b>
                <span className="text-right">
                  <small className="block text-[10.5px] font-bold" style={{ color: "#7b766e" }}>custo/un.</small>
                  <span className="text-[13px] font-extrabold tabular-nums">{reais(p.custo_antes ?? 0)} → <span style={{ color: sobe ? "#FF7A6B" : "#4ADE80" }}>{reais(p.custo_depois ?? 0)}</span></span>
                </span>
                <span className="text-right">
                  <small className="block text-[10.5px] font-bold" style={{ color: "#7b766e" }}>margem</small>
                  <span className="text-[13px] font-extrabold tabular-nums">{pct(p.margem_antes)} → <span style={{ color: sobe ? "#FF7A6B" : "#4ADE80" }}>{pct(p.margem_depois)}</span></span>
                </span>
              </div>
            ))}
          </div>
        );
      })}
      <span className="text-[12px]" style={{ color: "#b9b3a6" }}>As vendas que você já fez não mudam. As próximas usam o custo novo.</span>
    </section>
  );
}
