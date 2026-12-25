/* Next target, missions of the month and the list, as in the seller ranking. */
import { useState } from "react";
import { CalendarCheck, Check, ChevronDown, Crown, Flame, Footprints } from "lucide-react";
import { ligaDe, linhasDaLista, nivelLiga } from "../lib/liga";
import type { LinhaRanking, Missoes } from "../types";
import { Brasao } from "./brasao";
import { Barra, Cartao, Etiqueta, OK, OURO, reais, Rotulo, SUAVE } from "./pecas";

function Lado({ c, rotulo, cor }: { c: LinhaRanking; rotulo: string; cor: string }) {
  const liga = ligaDe(c.total);
  return (
    <div className="flex-1 min-w-0 text-center">
      <span className="inline-block text-white text-[10px] font-black tracking-wider px-2.5 py-0.5 rounded-full mb-1" style={{ background: cor }}>{rotulo}</span>
      <div className="grid place-items-center"><Brasao brasao={c.brasao} nivel={c.nivel} tamanho={74} nome={c.nome} /></div>
      <p className="text-[14px] font-black leading-tight mt-1.5 break-words">{c.nome}</p>
      <p className="text-[12px]" style={{ color: "#8f887c" }}>{c.posicao}º · <b style={{ color: liga.cor }}>{liga.nome}</b></p>
      <p className="text-[15px] font-black tabular-nums">{reais(c.total)}</p>
    </div>
  );
}

export function AlvoCard({ ranking }: { ranking: LinhaRanking[] }) {
  const i = ranking.findIndex((c) => c.meu), eu = ranking[i], alvo = ranking[i - 1];
  if (!eu) return null;
  if (!alvo) {
    const atras = ranking[1];
    return <Cartao tom="ouro" className="text-center"><Crown className="w-7 h-7 mx-auto" style={{ color: OURO }} fill={OURO} /><Rotulo cor={OURO} className="mt-1.5">Seu clã lidera o mês</Rotulo>
      <p className="text-[13px]" style={{ color: SUAVE }}>{atras ? `${reais(eu.total - atras.total)} na frente. Defenda o topo.` : "Quando outro clã entrar, a disputa começa."}</p></Cartao>;
  }
  const liga = ligaDe(eu.total), falta = alvo.total - eu.total;
  return (
    <section className="rounded-[18px] border p-3.5" style={{ borderColor: "#26262e", background: `radial-gradient(130% 80% at 50% 12%,${liga.cor}26,#070707 62%)` }}>
      <p className="text-center text-[11px] font-bold tracking-[.2em]" style={{ color: liga.cor }}>PRÓXIMO ALVO · ULTRAPASSAGEM</p>
      <div className="flex items-start gap-1 mt-3">
        <Lado c={eu} rotulo="VOCÊS" cor="#2e7d32" />
        <span className="x1-vs x1-vs-glow text-[28px] font-black italic mt-12" style={{ color: OURO }}>VS</span>
        <Lado c={alvo} rotulo="ALVO" cor="#c93a39" />
      </div>
      <p className="text-center text-[11px] tracking-[.2em] mt-2.5" style={{ color: "#a1a1a1" }}>FALTAM PRA ULTRAPASSAR</p>
      <p key={falta} className="text-center mb-1.5"><span className="x1-pop text-[32px] leading-tight font-black tabular-nums" style={{ color: OURO }}>{reais(Math.max(1, Math.ceil(falta)))}</span></p>
      <Barra pct={alvo.total ? (eu.total / alvo.total) * 100 : 0} altura={10} />
    </section>
  );
}

export function MissoesCard({ m, mes }: { m: Missoes; mes: string }) {
  const lista = [
    { icone: Flame, titulo: "Todo o clã na rua no mesmo dia", feita: !!m.todos_na_rua, sub: m.todos_na_rua ? `feita dia ${Number(m.todos_na_rua.slice(8))}` : "ainda não rolou" },
    { icone: CalendarCheck, titulo: "Cumprir 3 focos da semana", feita: m.pactos >= 3, sub: `${Math.min(3, m.pactos)} de 3` },
    { icone: Footprints, titulo: "Somar 8 dias de rua por pessoa", feita: m.dias_meta > 0 && m.dias_rua >= m.dias_meta, sub: `${m.dias_rua} de ${m.dias_meta} dias` },
  ];
  const [aberto, setAberto] = useState(false);
  return (
    <Cartao style={{ paddingBlock: 4 }}>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto((v) => !v)} className="w-full min-h-[48px] flex items-center gap-2 text-left"><b className="flex-1 text-[15px] font-extrabold">Missões de {mes}</b><Etiqueta cor={OURO}>{lista.filter((x) => x.feita).length} de 3</Etiqueta><ChevronDown className={`w-[18px] h-[18px] transition-transform ${aberto ? "rotate-180" : ""}`} style={{ color: SUAVE }} /></button>
      {aberto && <ul>
        {lista.map(({ icone: Icone, ...x }, i) => (
          <li key={x.titulo} className="flex items-center gap-3 py-2.5" style={i ? { borderTop: "1px solid #22201a" } : undefined}>
            <span className="w-[42px] h-[42px] rounded-full grid place-items-center shrink-0" style={x.feita ? { background: "linear-gradient(160deg,#ffe58a,#f5b800 45%,#9a6d00)", border: "2px solid #ffe58a", color: "#3a2a00" } : { background: "#1b1c22", border: "2px dashed #4a463e", color: "#8f887c" }}><Icone className="w-5 h-5" /></span>
            <div className="flex-1 min-w-0"><p className="text-[15px] font-extrabold leading-snug">{x.titulo}</p><p className="text-[12px]" style={{ color: x.feita ? OK : "#8f887c" }}>{x.sub}</p></div>
            {x.feita && <Check className="w-[18px] h-[18px]" strokeWidth={3} style={{ color: OK }} aria-label="feita" />}
          </li>
        ))}
      </ul>}
    </Cartao>
  );
}

function Movimento({ n }: { n: number }) {
  if (!n) return <span className="text-[11px] font-black" style={{ color: "#6b665c" }} aria-label="mesma posição de ontem">=</span>;
  return <span className="text-[11px] font-black" style={{ color: n > 0 ? OK : "#ff7d8c" }} aria-label={n > 0 ? `subiu ${n}` : `desceu ${-n}`}>{n > 0 ? "▲" : "▼"} {Math.abs(n)}</span>;
}

export function ListaClas({ ranking }: { ranking: LinhaRanking[] }) {
  const [tudo, setTudo] = useState(false);
  const linhas = linhasDaLista(ranking, tudo);
  if (linhas.length === 0) return null;
  let ultima = -1, antes = 3;
  return (
    <section className="grid gap-1.5" aria-label="Outros clãs">
      {linhas.map((c) => {
        const liga = ligaDe(c.total), k = nivelLiga(c.total), nova = k !== ultima, pulo = c.posicao - antes > 1;
        ultima = k; antes = c.posicao;
        return (
          <div key={c.cla_id} className="grid gap-1.5">
            {pulo && <p className="text-center tracking-[.3em]" style={{ color: "#5d584f" }} aria-hidden>···</p>}
            {nova && <p className="flex items-center gap-2 text-[11px] font-black tracking-[.15em] uppercase pt-1 before:content-[''] before:flex-1 before:h-px before:bg-current before:opacity-30 after:content-[''] after:flex-1 after:h-px after:bg-current after:opacity-30" style={{ color: liga.cor }}>Liga {liga.nome}</p>}
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl border" style={c.meu ? { background: "#1a1305", borderColor: liga.cor, boxShadow: `0 0 14px ${liga.cor}66` } : { background: "#0e0e10", borderColor: "transparent" }}>
              <span className="w-7 text-center shrink-0"><b className="block text-[16px] leading-tight tabular-nums" style={{ color: liga.cor }}>{c.posicao}</b><Movimento n={c.ontem - c.posicao} /></span>
              <Brasao brasao={c.brasao} nivel={c.nivel} tamanho={38} />
              <div className="flex-1 min-w-0"><p className="text-[15px] font-extrabold truncate">{c.nome}{c.meu && <span className="ml-1.5 text-[10px] font-black px-1.5 py-0.5 rounded" style={{ background: OURO, color: "#1a1305" }}>VOCÊS</span>}</p><p className="text-[12px]" style={{ color: "#8f887c" }}>{c.membros} pessoas</p></div>
              <b className="text-[15px] tabular-nums">{reais(c.total)}</b>
            </div>
          </div>
        );
      })}
      {ranking.length > 8 && <button type="button" onClick={() => setTudo(!tudo)} className="h-11 rounded-xl border flex items-center justify-center gap-1.5 text-[13.5px]" style={{ borderColor: "#2a2a30", color: "#a1a1a1" }}>{tudo ? "Mostrar menos" : `Ver ranking completo (${ranking.length} clãs)`}<ChevronDown className={`w-4 h-4 ${tudo ? "rotate-180" : ""}`} /></button>}
    </section>
  );
}
