/* E7 (Rick, 29/11/2026): minimal "A receber" card of the Resumo, only when a day still has money
   that did not come in. "Recebi" = it came in today (cash, never a new sale); "Não vai pagar" =
   a loss, taken from the profit once. Both can be undone. */
import { useState } from "react";
import type { Baixa, CaloteDia } from "../api/calotes-schema";
import { COR, Moldura, reais, Titulo } from "./pecas";

const FEITO: Record<Baixa, string> = { recebido: "Recebido hoje", perda: "Marcado como calote" };
const VISIVEIS = 3;
const diaMes = (dia: string) => { const [, m, d] = dia.split("-"); return `${d}/${m}`; };

function Item({ d, feito, ocupado, onBaixar, onDesfazer }: { d: CaloteDia; feito?: Baixa; ocupado: boolean; onBaixar: (t: Baixa, valor: number) => void; onDesfazer: () => void }) {
  // the bank shows part of it arrived later: one tap settles exactly that, the rest stays pending
  const peloBanco = d.banco_depois > 0 ? Math.min(d.banco_depois, d.pendente) : 0;
  return (
    <li className="py-3" style={{ borderTop: `1px solid ${COR.linha}` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[14px] font-bold" style={{ color: COR.texto }}>Vendas de {diaMes(d.dia)}</p>
          <p className="text-[12px] mt-0.5" style={{ color: COR.mute }}>
            {d.recebido > 0 ? `de ${reais(d.original)}, já recebeu ${reais(d.recebido)}` : "não caiu no fechamento do dia"}
          </p>
          {d.banco_depois > 0 && <p className="text-[12px] mt-0.5 font-semibold" style={{ color: COR.verde }}>Entrou {reais(d.banco_depois)} de Pix depois do DEFCON. Confira se é deste dia.</p>}
        </div>
        <p className="text-[16px] font-black tabular-nums shrink-0" style={{ color: "#F2B43A" }}>{reais(d.pendente)}</p>
      </div>
      {feito ? (
        <div className="flex items-center justify-between gap-2 mt-2">
          <p className="text-[13px] font-bold" style={{ color: feito === "recebido" ? COR.verde : COR.vermelho }}>{FEITO[feito]}</p>
          <button type="button" onClick={onDesfazer} disabled={ocupado} className="min-h-11 px-2 text-[13px] font-extrabold" style={{ color: COR.ouro }}>Desfazer</button>
        </div>
      ) : (
        <div className="flex gap-2 mt-2.5">
          <button type="button" onClick={() => onBaixar("recebido", peloBanco || d.pendente)} disabled={ocupado} className="flex-1 min-h-11 rounded-xl text-[13.5px] font-extrabold active:opacity-70 disabled:opacity-50"
            style={{ background: COR.ouro, color: "#1A1200" }}>{peloBanco ? `Recebi ${reais(peloBanco)}` : "Recebi"}</button>
          <button type="button" onClick={() => onBaixar("perda", d.pendente)} disabled={ocupado} className="flex-1 min-h-11 rounded-xl text-[13.5px] font-extrabold active:opacity-70 disabled:opacity-50"
            style={{ background: "rgba(255,255,255,.06)", color: COR.texto, border: `1px solid ${COR.borda}` }}>Não vai pagar</button>
        </div>
      )}
    </li>
  );
}

export function CalotesPendentes({ dias, ocupado = false, embutido = false, onBaixar, onDesfazer }: {
  dias: CaloteDia[]; ocupado?: boolean; embutido?: boolean; onBaixar: (d: CaloteDia, t: Baixa, valor: number) => Promise<string>; onDesfazer: (id: string) => Promise<unknown>;
}) {
  const [feitos, setFeitos] = useState<{ d: CaloteDia; t: Baixa; id: string }[]>([]);
  const [todos, setTodos] = useState(false);
  const [erro, setErro] = useState(false);
  // the most relevant first (this month, then the larger amounts); older ones stay behind "Ver mais"
  const mes = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  const relevancia = (d: CaloteDia) => (d.dia.startsWith(mes) ? 1e9 : 0) + d.pendente;
  const abertos = dias.filter((d) => !feitos.some((f) => f.d.dia === d.dia)).sort((a, b) => relevancia(b) - relevancia(a));
  if (abertos.length === 0 && feitos.length === 0) return null;
  const lista = [...feitos.map((f) => ({ d: f.d, f })), ...abertos.map((d) => ({ d, f: undefined as (typeof feitos)[number] | undefined }))];
  const mostrar = todos ? lista : lista.slice(0, VISIVEIS + feitos.length);
  const total = abertos.reduce((s, d) => s + d.pendente, 0);
  const tentar = async (fn: () => Promise<void>) => { setErro(false); try { await fn(); } catch { setErro(true); } };
  return (
    <Moldura embutido={embutido} rotulo="A receber" titulo={<Titulo cor="#F2B43A">{abertos.length ? `A receber · ${reais(total)}` : "Tudo resolvido"}</Titulo>}>
      {abertos.length > 0 && !embutido && <p className="text-[12.5px] mt-1.5 mb-1" style={{ color: COR.mute }}>Vendido e ainda não recebido. Só vira prejuízo se você marcar que não vai pagar.</p>}
      {erro && <p className="text-[12.5px] mt-1.5" style={{ color: COR.vermelho }}>Não consegui salvar. Tenta de novo.</p>}
      <ul className="mt-1">
        {mostrar.map(({ d, f }) => (
          <Item key={d.dia} d={d} feito={f?.t} ocupado={ocupado}
            onBaixar={(t, valor) => tentar(async () => { const id = await onBaixar(d, t, valor); setFeitos((x) => [{ d, t, id }, ...x]); })}
            onDesfazer={() => f && tentar(async () => { await onDesfazer(f.id); setFeitos((x) => x.filter((y) => y.id !== f.id)); })} />
        ))}
      </ul>
      {!todos && lista.length > mostrar.length && (
        <button type="button" onClick={() => setTodos(true)} className="min-h-11 text-[13.5px] font-extrabold text-left" style={{ color: COR.ouro }}>
          Ver mais {lista.length - mostrar.length}{embutido ? " · pode deixar pra depois" : ""}
        </button>
      )}
    </Moldura>
  );
}
