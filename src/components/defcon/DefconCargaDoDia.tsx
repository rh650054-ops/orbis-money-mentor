/* ============================================================
   CARGA DO DIA — v2 premium (Rick, 05/09).
   Entra ENTRE o "Modo Desafio" e o DEFCON rodando.
     • Hero: "se vender tudo entra R$X", custo da carga, meta do dia e
       com quantas unidades a meta bate.
     • Cada produto: quantidade (− / +), custo, ontem vendeu N de M,
       e os PREÇOS editáveis aqui mesmo: 1 unidade (products.sale_price)
       e combos (product_price_tiers: 2 un, 3 un…). É essa faixa que faz
       a venda de R$25 no DEFCON descontar 2 unidades e contar 1 venda.
     • Card verde: o que aconteceu ontem com a carga (zerou / sobrou).
   "hoje eu não controlo estoque" → começa do mesmo jeito, sem carga.
   Todo hook fica ACIMA do primeiro return.
   ============================================================ */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Package, Play, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { useDefconLoadout, type ProductOption } from "@/hooks/useDefconLoadout";
import { getBrazilDateDaysAgo } from "@/shared/lib/date-utils";
import { AvisoEstoqueCarga } from "./aviso-estoque-carga";
import { ContagemPendente, SugestaoDeCarga, gruposDeVenda, useContagensRecentes } from "@/features/contagem-do-dia";
import { fraseDeOntem } from "./carga-ontem";
import { CargaEscolher } from "./carga-escolher";
import { CargaGrupo } from "./carga-grupo";
import { CargaProduto } from "./carga-produto";
import { CargaResumo } from "./carga-resumo";
import { CargaSabores } from "./carga-sabores";

const brl0 = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Math.round(n));
const brl2 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Tier = { qty: number; price: number };
type Ontem = { qty_initial: number; qty_sold: number };

export function DefconCargaDoDia({ userId, dailyGoal = 0, onComecar, starting }: { userId: string; dailyGoal?: number; onComecar: () => void; starting?: boolean }) {
  const { loadout, products, loading, reload, updateQty, levarVarios, aviso, confirmarAviso, levarSoOQueTem, fecharAviso } = useDefconLoadout(userId);
  const [tiers, setTiers] = useState<Record<string, Tier[]>>({});
  const [precoLocal, setPrecoLocal] = useState<Record<string, number>>({});
  const [ontem, setOntem] = useState<Record<string, Ontem>>({});
  const [escolher, setEscolher] = useState(false);

  // faixas de preço + carga de ontem (uma vez)
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    (async () => {
      const [{ data: t }, { data: o }] = await Promise.all([
        supabase.from("product_price_tiers" as any).select("product_id, qty, price").eq("user_id", userId).order("qty"),
        supabase.from("defcon_daily_loadout").select("product_id, qty_initial, qty_sold").eq("user_id", userId).eq("date", getBrazilDateDaysAgo(1)),
      ]);
      if (!vivo) return;
      const mapa: Record<string, Tier[]> = {};
      for (const r of (t as any[]) ?? []) (mapa[r.product_id] ??= []).push({ qty: Number(r.qty), price: Number(r.price) });
      setTiers(mapa);
      const mo: Record<string, Ontem> = {};
      for (const r of (o as any[]) ?? []) mo[r.product_id] = { qty_initial: Number(r.qty_initial) || 0, qty_sold: Number(r.qty_sold) || 0 };
      setOntem(mo);
    })();
    return () => { vivo = false; };
  }, [userId]);

  const precoDe = useCallback((p: ProductOption | undefined) => (p ? (precoLocal[p.id] ?? (Number(p.sale_price) || 0)) : 0), [precoLocal]);

  const salvarPreco1 = useCallback(async (pid: string, n: number) => {
    if (n <= 0) return;
    setPrecoLocal((m) => ({ ...m, [pid]: n }));
    const { error } = await supabase.from("products").update({ sale_price: n }).eq("id", pid).eq("user_id", userId);
    if (error) avisar.usuario("Não consegui salvar o preço. Tenta de novo.", error, "DefconCargaDoDia: salvar preço");
  }, [userId]);

  const salvarTier = useCallback(async (pid: string, qty: number, price: number) => {
    if (price <= 0) return;
    setTiers((m) => {
      const lista = (m[pid] ?? []).filter((x) => x.qty !== qty).concat({ qty, price }).sort((a, b) => a.qty - b.qty);
      return { ...m, [pid]: lista };
    });
    const { error } = await supabase.from("product_price_tiers" as any).upsert({ user_id: userId, product_id: pid, qty, price }, { onConflict: "product_id,qty" });
    if (error) avisar.usuario("Não consegui salvar o preço por quantidade. Tenta de novo.", error, "DefconCargaDoDia: salvar faixa");
  }, [userId]);

  const removerTier = useCallback(async (pid: string, qty: number) => {
    setTiers((m) => ({ ...m, [pid]: (m[pid] ?? []).filter((x) => x.qty !== qty) }));
    const { error } = await supabase.from("product_price_tiers" as any).delete().eq("product_id", pid).eq("qty", qty);
    if (error) avisar.usuario("Não consegui remover o preço por quantidade. Tenta de novo.", error, "DefconCargaDoDia: remover faixa");
  }, []);

  // resumo da carga
  const resumo = useMemo(() => {
    let itens = 0, custo = 0, potencial = 0;
    for (const l of loadout) {
      const p = products.find((x) => x.id === l.product_id);
      const q = Number(l.qty_initial) || 0;
      itens += q;
      custo += q * (Number(p?.cost) || 0);
      potencial += q * precoDe(p);
    }
    const sobra = potencial - custo;
    const precoMedio = itens > 0 ? potencial / itens : 0;
    const unidadesMeta = dailyGoal > 0 && precoMedio > 0 ? Math.ceil(dailyGoal / precoMedio) : 0;
    const pctMeta = potencial > 0 && dailyGoal > 0 ? Math.min(100, Math.round((dailyGoal / potencial) * 100)) : 0;
    const bateMeta = dailyGoal > 0 && potencial >= dailyGoal;
    return { itens, custo, potencial, sobra, unidadesMeta, pctMeta, bateMeta, produtos: loadout.length };
  }, [loadout, products, precoDe, dailyGoal]);

  // flavours at the same price and combos are one card: on the street they are one button
  const grupos = useMemo(() => gruposDeVenda(
    loadout.map((l) => { const p = products.find((x) => x.id === l.product_id); return { ...l, linha: l.id, id: l.product_id, name: l.product_name, sale_price: precoDe(p) }; }), tiers,
  ).map((g) => g.map((x) => ({ ...x, id: x.linha }))), [loadout, products, precoDe, tiers]);

  // card verde: o que ontem contou (com a contagem do fim do dia, quando ele fez)
  const contadas = useContagensRecentes(userId).data?.dias;
  const frase = useMemo(() => fraseDeOntem(loadout, ontem, contadas?.find((d) => d.dia === getBrazilDateDaysAgo(1))?.itens, grupos.some((g) => g.length > 1)), [loadout, ontem, contadas, grupos]);

  return (
    <div className="min-h-[100dvh] bg-background pt-safe pb-safe px-5 pt-5 pb-10 max-w-md mx-auto orbis-stagger">
      <p className="text-[10.5px] font-black uppercase tracking-[.18em]" style={{ color: "var(--orbis-gold)" }}>Antes de começar</p>
      <p className="font-display text-[26px] font-extrabold leading-tight tracking-tight mt-1">Carga do dia</p>
      <p className="text-[13px] mt-1" style={{ color: "var(--orbis-fg-2)" }}>O que você vai levar, quanto vale e se bate a meta.</p>

      <CargaResumo itens={resumo.itens} produtos={resumo.produtos} potencial={resumo.potencial} custo={resumo.custo} sobra={resumo.sobra}
        meta={dailyGoal} unidadesMeta={resumo.unidadesMeta} onEscolher={() => setEscolher(true)} />

      <ContagemPendente userId={userId} onContou={() => { void reload(); }} />
      {products.length > 0 && <SugestaoDeCarga userId={userId} produtos={products} carga={loadout}
        onLevar={(itens) => levarVarios(itens.flatMap((i) => { const product = products.find((p) => p.id === i.id); return product ? [{ product, qty: i.qtd }] : []; }))} />}

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin" style={{ color: "var(--orbis-fg-3)" }} /></div>
      ) : products.length === 0 ? (
        <div className="rounded-[20px] border mt-3 p-5 text-center" style={{ borderColor: "rgba(245,184,0,.3)", background: "rgba(245,184,0,.05)" }}>
          <Package className="w-6 h-6 mx-auto" style={{ color: "var(--orbis-gold)" }} />
          <p className="text-[14.5px] font-semibold mt-3">Você ainda não cadastrou produto</p>
          <p className="text-[12.5px] mt-1.5" style={{ color: "var(--orbis-fg-3)" }}>Cadastra o que você vende e quanto custa — uma vez só. O preço você acerta aqui, todo dia.</p>
          <Link to="/products" className="orbis-cta w-full mt-4 inline-flex">CADASTRAR O QUE VOU LEVAR</Link>
        </div>
      ) : (
        <>
          {loadout.length > 0 && (
            <div className="flex items-end justify-between mt-6">
              <div>
                <p className="text-[17px] font-extrabold tracking-tight">Na sua carga</p>
                <p className="text-[12px] mt-0.5" style={{ color: "var(--orbis-fg-3)" }}>Os preços aparecem na hora da venda.</p>
              </div>
              <span className="text-[12px] font-bold" style={{ color: "var(--orbis-fg-3)" }}>{resumo.produtos} {resumo.produtos === 1 ? "produto" : "produtos"}</span>
            </div>
          )}
          {grupos.map((g) => g.length > 1 ? (
            <CargaGrupo key={g.map((x) => x.id).join()} itens={g} custoDe={(pid) => Number(products.find((x) => x.id === pid)?.cost) || 0} preco={precoDe(products.find((x) => x.id === g[0]!.product_id))}
              faixas={tiers[g[0]!.product_id] ?? []} onQtd={updateQty}
              onPreco={(n) => { for (const l of g) void salvarPreco1(l.product_id, n); }}
              onFaixa={(qty, n) => { for (const l of g) void (n > 0 ? salvarTier(l.product_id, qty, n) : removerTier(l.product_id, qty)); }} />
          ) : (
            <CargaProduto key={g[0]!.id} l={g[0]!} custo={Number(products.find((x) => x.id === g[0]!.product_id)?.cost) || 0} preco={precoDe(products.find((x) => x.id === g[0]!.product_id))}
              faixas={tiers[g[0]!.product_id] ?? []} onQtd={updateQty} onPreco={(n) => void salvarPreco1(g[0]!.product_id, n)}
              onFaixa={(qty, n) => void (n > 0 ? salvarTier(g[0]!.product_id, qty, n) : removerTier(g[0]!.product_id, qty))}>
              <CargaSabores userId={userId} l={g[0]!} onSalvou={reload} />
            </CargaProduto>
          ))}

          <button type="button" onClick={() => setEscolher(true)} data-tour="loadout-add"
            className="w-full h-[54px] rounded-[16px] mt-3 flex items-center justify-center gap-2 text-[14.5px] font-extrabold active:scale-[.98]"
            style={{ border: "1px solid rgba(245,184,0,.55)", color: "var(--orbis-gold)", background: "linear-gradient(180deg,rgba(245,184,0,.10),rgba(245,184,0,.03))" }}>
            <Package className="w-[18px] h-[18px]" strokeWidth={2.4} /> {loadout.length ? "Adicionar ou mudar produtos" : "Escolher o que vou levar"}
          </button>
        </>
      )}

      {/* ONTEM */}
      {resumo.itens > 0 && frase && (
        <div className="rounded-[16px] border mt-4 px-[15px] py-[13px] flex items-center gap-3" style={{ borderColor: "rgba(61,214,140,.30)", background: "rgba(61,214,140,.07)" }}>
          <span className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0" style={{ background: "rgba(61,214,140,.15)", color: "#3DD68C" }}><TrendingUp className="w-[17px] h-[17px]" strokeWidth={2.2} /></span>
          <span className="flex-1 min-w-0">
            <b className="block text-[13.5px] font-bold leading-snug">{frase}</b>
            <small className="block text-[12px] mt-0.5 leading-snug" style={{ color: "var(--orbis-fg-2)" }}>Bora zerar — dá {brl0(resumo.potencial)} na mão.</small>
          </span>
        </div>
      )}

      <button onClick={onComecar} disabled={starting}
        className="w-full h-[58px] rounded-[18px] mt-6 font-extrabold text-[16.5px] tracking-wide flex items-center justify-center gap-2 active:scale-[.98] transition"
        style={{ background: "linear-gradient(180deg,#F2465A,#E5354A)", color: "#FFF", boxShadow: "0 14px 32px -10px rgba(229,53,74,.9)" }}>
        {starting ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Play className="w-[18px] h-[18px]" fill="#fff" strokeWidth={0} /> COMEÇAR O DIA{resumo.itens > 0 ? ` · ${resumo.itens} un` : ""}</>}
      </button>
      <button onClick={onComecar} disabled={starting} className="w-full mt-2 py-2 text-[12px] font-semibold underline underline-offset-4 decoration-white/20" style={{ color: "var(--orbis-fg-3)" }}>hoje eu não controlo estoque</button>

      <CargaEscolher aberto={escolher} products={products} loadout={loadout} onFechar={() => setEscolher(false)}
        onLevar={async (itens) => { await levarVarios(itens); }} />
      <AvisoEstoqueCarga aviso={aviso} onTenhoMais={() => { void confirmarAviso(); }} onSoOQueTem={() => { void levarSoOQueTem(); }} onFechar={fecharAviso} />
    </div>
  );
}
