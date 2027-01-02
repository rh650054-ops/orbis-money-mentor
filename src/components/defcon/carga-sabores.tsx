/* Carga do dia — a product registered with flavours inside it: how many of each are going. Optional:
   without the split the count at the end of the day is by product. */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import type { LoadoutItem } from "@/hooks/useDefconLoadout";

interface Sabor { id: string; nome: string; qtd: number }

export function CargaSabores({ userId, l, onSalvou }: { userId: string; l: LoadoutItem; onSalvou: () => Promise<unknown> }) {
  const [sabores, setSabores] = useState<Sabor[]>([]);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const [v, c] = await Promise.all([
        supabase.from("product_variants" as never).select("id, name, posicao").eq("product_id", l.product_id).eq("user_id", userId).order("posicao"),
        supabase.from("defcon_daily_loadout").select("sabores" as never).eq("id", l.id).maybeSingle(),
      ]);
      // a database without the column yet: no split, the card is as before
      if (!vivo || v.error || c.error) return;
      const salvos = ((c.data as unknown as { sabores: { id: string; qtd: number }[] | null } | null)?.sabores) ?? [];
      setSabores(((v.data as unknown as { id: string; name: string }[]) ?? []).map((x) => ({ id: x.id, nome: x.name, qtd: Number(salvos.find((s) => s.id === x.id)?.qtd) || 0 })));
    })();
    return () => { vivo = false; };
  }, [userId, l.product_id, l.id]);

  if (sabores.length < 2) return null;
  const soma = sabores.reduce((t, s) => t + s.qtd, 0);
  const falta = Number(l.qty_initial) - soma;
  const mudar = async (id: string, qtd: number) => {
    const novo = sabores.map((s) => (s.id === id ? { ...s, qtd: Math.max(0, qtd) } : s));
    setSabores(novo);
    const total = novo.reduce((t, s) => t + s.qtd, 0);
    const { error } = await supabase.from("defcon_daily_loadout")
      .update({ sabores: novo.filter((s) => s.qtd > 0), ...(total > Number(l.qty_initial) ? { qty_initial: total } : {}) } as never).eq("id", l.id);
    if (error) avisar.usuario("Não consegui salvar o sabor. Tenta de novo.", error, "carga-sabores: salvar");
    else if (total > Number(l.qty_initial)) await onSalvou();
  };
  return (
    <div className="mt-3 rounded-[14px] px-3 py-1" style={{ background: "rgba(0,0,0,.35)", border: "1px solid rgba(255,255,255,.08)" }}>
      {sabores.map((s, n) => (
        <div key={s.id} className="flex items-center gap-3 py-2" style={n ? { borderTop: "1px solid rgba(255,255,255,.07)" } : undefined}>
          <span className="flex-1 min-w-0 text-[14.5px] font-semibold truncate">{s.nome}</span>
          <input type="text" inputMode="numeric" pattern="[0-9]*" aria-label={`Quantos de ${s.nome}`} defaultValue={s.qtd || ""} key={`${s.id}:${s.qtd}`} placeholder="0"
            onFocus={(e) => e.currentTarget.select()} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            onBlur={(e) => { const q = parseInt(e.currentTarget.value.replace(/\D/g, ""), 10) || 0; if (q !== s.qtd) void mudar(s.id, q); }}
            className="w-16 h-11 rounded-[12px] bg-transparent text-center text-[17px] font-extrabold outline-none tabular-nums" style={{ border: "1px solid rgba(255,255,255,.16)" }} />
        </div>
      ))}
      {falta > 0 && <p className="text-[12px] font-semibold py-2" style={{ color: "var(--orbis-gold)" }}>Falta dizer o sabor de {falta}.</p>}
    </div>
  );
}
