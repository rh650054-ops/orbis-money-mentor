/* Season card (league, trail) and the monthly podium: same badges and look as the seller ranking, with crests. */
import { Clock, Crown } from "lucide-react";
import { diasNoMes, LIGAS, ligaDe, nivelLiga, nomeDoMes, progressoTrilha, proximaLiga } from "../lib/liga";
import type { LinhaRanking } from "../types";
import { Brasao } from "./brasao";
import { OURO, reais, SUAVE } from "./pecas";

export function DiasRestantes({ hoje }: { hoje: string }) {
  const n = diasNoMes(hoje);
  return <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold" style={{ borderColor: "#2a2823", background: "#16151a" }}><Clock className="w-3.5 h-3.5" />{n === 1 ? "último dia" : `faltam ${n} dias`}</span>;
}

export function TemporadaCard({ eu, de, hoje }: { eu: LinhaRanking; de: number; hoje: string }) {
  const liga = ligaDe(eu.total), prox = proximaLiga(eu.total), pct = progressoTrilha(eu.total), nivel = nivelLiga(eu.total);
  return (
    <section className="rounded-[20px] border p-3.5" style={{ borderColor: `${liga.cor}66`, background: `radial-gradient(120% 80% at 50% 0,${liga.cor}33,#0b0b0d 65%)` }}>
      <div className="flex items-center gap-3">
        <img src={liga.icone} alt="" className="w-[60px] h-[60px] object-contain" />
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-black tracking-[.13em] uppercase" style={{ color: liga.cor }}>Temporada de {nomeDoMes(hoje)}</p>
          <p className="text-[21px] font-black leading-tight">Liga {liga.nome}</p>
          <p className="text-[13px]" style={{ color: SUAVE }}>{prox ? <>Faltam <b className="tabular-nums" style={{ color: OURO }}>{reais(Math.ceil(prox.de - eu.total))}</b> pra Liga {prox.nome}</> : "É a liga mais alta"}</p>
        </div>
        <div className="text-center"><b key={eu.posicao} className="x1-pop block text-[27px] leading-none font-black tabular-nums" style={{ color: OURO }}>{eu.posicao}º</b><span className="text-[12px]" style={{ color: "#8f887c" }}>de {de}</span></div>
      </div>
      <div className="relative h-[104px] mt-3 mx-5" aria-hidden>
        <span className="absolute inset-x-0 top-[66px] h-2 rounded-full overflow-hidden" style={{ background: "#26262e" }}><i className="block h-full transition-[width] duration-700" style={{ width: `${pct}%`, background: "linear-gradient(90deg,#CD7F45,#9FB2CC,#F2B43A)" }} /></span>
        {LIGAS.map((l, i) => (
          <span key={l.nome} className="absolute top-12 w-11 -ml-[22px] text-center text-[11px] font-extrabold leading-tight" style={{ left: `${i * 20}%`, color: i === nivel ? l.cor : "#8a8378" }}>
            <img src={l.icone} alt="" className="w-11 h-11 object-contain" style={i > nivel ? { filter: "grayscale(1) brightness(.5)" } : undefined} />{i ? `${l.de / 1000} mil` : "início"}
          </span>
        ))}
        <span className="absolute top-0 -ml-[20px] transition-[left] duration-700" style={{ left: `${pct}%` }}><Brasao brasao={eu.brasao} nivel={1} tamanho={40} /></span>
      </div>
    </section>
  );
}

function Pilar({ c, p }: { c: LinhaRanking | undefined; p: 1 | 2 | 3 }) {
  if (!c) return <div className="flex-1" />;
  const liga = ligaDe(c.total);
  return (
    <div className="flex-1 min-w-0 text-center">
      {p === 1 && <Crown className="w-7 h-7 mx-auto mb-1 orbis-float" style={{ color: "#F5D77A" }} fill="#F5D77A" />}
      <div className="grid place-items-center"><Brasao brasao={c.brasao} nivel={c.nivel} tamanho={p === 1 ? 76 : 56} nome={c.nome} /></div>
      <p className="text-[13px] font-black leading-tight mt-1.5 min-h-[32px] break-words" style={{ color: c.meu ? OURO : "#fff" }}>{c.nome}</p>
      <p className="text-[14px] font-black tabular-nums">{reais(c.total)}</p>
      <p className="text-[10px] font-black tracking-wider uppercase" style={{ color: liga.cor }}>{liga.nome}</p>
      <div className="mt-2 rounded-t-xl grid place-items-center font-black" style={{ height: p === 1 ? 104 : p === 2 ? 72 : 56, fontSize: p === 1 ? 30 : 22, background: `linear-gradient(180deg,${liga.cor}55,#101015 88%)`, border: `1px solid ${liga.cor}66`, borderBottom: 0 }}>{p}</div>
    </div>
  );
}
export function PodioClas({ ranking }: { ranking: LinhaRanking[] }) {
  return (
    <section className="rounded-[18px] border px-3.5 pt-3" style={{ borderColor: "#3a2c0a", background: "radial-gradient(120% 70% at 50% 0,rgba(245,181,68,.2),#120d04 62%)" }}>
      <p className="text-center text-[11px] tracking-[.3em] mb-2.5" style={{ color: "#F5D77A" }}>PÓDIO DO MÊS</p>
      <div className="flex items-end gap-2"><Pilar c={ranking[1]} p={2} /><Pilar c={ranking[0]} p={1} /><Pilar c={ranking[2]} p={3} /></div>
    </section>
  );
}
