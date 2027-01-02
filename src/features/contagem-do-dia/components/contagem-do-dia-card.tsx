/* The step at the end of the day. Only for who said in the morning what he was taking: nobody else
   sees it, and it never blocks "Finalizar dia". With one product there is nothing to guess: one tap. */
import { useState } from "react";
import { Check, Loader2, Package } from "lucide-react";
import { useContagemDoDia } from "../api/use-contagem";
import { useContar } from "../hooks/use-contar";
import { voltouPelaConta } from "../lib/conta";
import type { ContagemDoDia, ItemContado } from "../types";
import { ContarCaixa } from "./contar-caixa";

interface Props { userId: string; dia: string; /** units left per product, for the cost step of the same screen */ onSalvo?: (itens: ItemContado[]) => void }

function UmSo({ userId, c, voltaram, onSalvo, onOutro }: { userId: string; c: ContagemDoDia; voltaram: number; onSalvo: (i: ItemContado[]) => void; onOutro: () => void }) {
  const q = useContar(userId, c, onSalvo);
  const i = c.itens[0]!;
  return (
    <div>
      <p className="text-[18px] font-extrabold leading-tight">{voltaram === 0 ? `Acabou tudo de ${i.nome}?` : `Voltaram ${voltaram} de ${i.nome}?`}</p>
      <p className="text-[13px] mt-1" style={{ color: "#c9c3b6" }}>Levou {i.levou} e vendeu {c.lancadas}.</p>
      <div className="flex gap-2.5 mt-3.5">
        <button type="button" disabled={q.salvando} onClick={() => void q.gravar([{ product_id: i.product_id, variant_id: i.variant_id, levou: i.levou, voltou: voltaram }])}
          className="flex-1 h-12 rounded-[14px] text-[15px] font-extrabold flex items-center justify-center" style={{ background: "#F5B800", color: "#1A1200" }}>{q.salvando ? <Loader2 className="w-5 h-5 animate-spin" /> : "Isso"}</button>
        <button type="button" onClick={onOutro} className="flex-1 h-12 rounded-[14px] text-[15px] font-bold" style={{ border: "1px solid rgba(255,255,255,.2)" }}>Não, contei outro</button>
      </div>
      {q.falhou && <p role="alert" className="text-[12.5px] mt-2" style={{ color: "#FF8A7E" }}>Não consegui salvar. Tente de novo com internet.</p>}
    </div>
  );
}

export function ContagemDoDiaCard({ userId, dia, onSalvo }: Props) {
  const q = useContagemDoDia(userId, dia);
  const [abrir, setAbrir] = useState(false);
  const [depois, setDepois] = useState(false);
  const c = q.data;
  if (!c || !c.itens.some((i) => i.levou > 0)) return null;
  const pelaConta = voltouPelaConta(c.itens, c.lancadas);
  const pronto = (itens: ItemContado[]) => { setAbrir(false); setDepois(false); onSalvo?.(itens); };
  const nome = (x: ItemContado) => c.itens.find((i) => i.product_id === x.product_id && i.variant_id === x.variant_id)?.nome ?? "";

  let corpo;
  if (c.contagem && !abrir) {
    corpo = (
      <div>
        <p className="text-[15px] font-extrabold flex items-center gap-2" style={{ color: "#3DD68C" }}><Check className="w-5 h-5" strokeWidth={3} /> Estoque certo</p>
        <ul className="mt-2">{c.contagem.itens.map((x) => (
          <li key={`${x.product_id}:${x.variant_id}`} className="flex justify-between gap-3 py-1.5 text-[14px]">
            <span className="font-semibold min-w-0">{nome(x)}</span><span className="shrink-0 tabular-nums" style={{ color: "#c9c3b6" }}>saíram <b style={{ color: "#F4F1EA" }}>{x.levou - x.voltou}</b> · voltaram {x.voltou}</span>
          </li>))}</ul>
        <button type="button" onClick={() => setAbrir(true)} className="h-11 text-[13px] font-bold" style={{ color: "#F5B800" }}>Contar de novo</button>
      </div>
    );
  } else if (depois) {
    corpo = <button type="button" onClick={() => setDepois(false)} className="w-full min-h-11 flex items-center justify-between gap-3 text-left text-[14px] font-semibold"><span>Caixa sem contar</span><span className="font-bold shrink-0" style={{ color: "#F5B800" }}>Contar agora</span></button>;
  } else if (pelaConta != null && !abrir) {
    corpo = <UmSo userId={userId} c={c} voltaram={pelaConta} onSalvo={pronto} onOutro={() => setAbrir(true)} />;
  } else {
    corpo = <ContarCaixa userId={userId} c={c} onSalvo={pronto} onDepois={() => { setAbrir(false); setDepois(true); }} />;
  }
  return (
    <section aria-label="Contagem da caixa" className="rounded-[20px] border px-4 pt-4 pb-3.5" style={{ borderColor: "rgba(245,184,0,.35)", background: "linear-gradient(170deg,#1a1408 0%,#0e0e0e 60%)", color: "#F4F1EA" }}>
      {!depois && <p className="text-[11px] font-black uppercase tracking-[.14em] flex items-center gap-1.5 mb-2" style={{ color: "#F5B800" }}><Package className="w-4 h-4" strokeWidth={2.4} /> Sua caixa</p>}
      {corpo}
    </section>
  );
}
