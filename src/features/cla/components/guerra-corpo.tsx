/* Pieces of the war page: my place, the ranking of the day, who went out, last sales and Sunday's podium. */
import { Check, Crown, Gift } from "lucide-react";
import { X1Avatar } from "@/components/x1/X1Avatar";
import { resumoGuerra } from "../lib/guerra";
import type { ClaGuerra, Guerra } from "../types";
import { Brasao } from "./brasao";
import { Cartao, CORAL, Etiqueta, OK, OURO, reais, Rotulo, SUAVE } from "./pecas";

export function MeuLugar({ guerra }: { guerra: Guerra }) {
  const { eu, alvo, atras, falta } = resumoGuerra(guerra);
  if (!eu) return null;
  return (
    <div className="flex items-center gap-3">
      <Brasao brasao={eu.brasao} nivel={eu.nivel} tamanho={70} nome={eu.nome} />
      <div className="flex-1 min-w-0">
        <p className="flex items-center gap-2.5"><b key={eu.total} className="x1-pop text-[32px] leading-tight font-black tabular-nums tracking-tight" style={{ color: alvo ? OURO : OK }}>{reais(eu.total)}</b><Etiqueta cor={alvo ? OURO : OK}>{eu.posicao}º de {guerra.clas.length}</Etiqueta></p>
        <p className="text-[14px] leading-snug mt-1" style={{ color: SUAVE }}>{alvo ? falta ? <>Faltam <b style={{ color: CORAL }}>{reais(falta)}</b> pra passar {alvo.nome}</> : `Empate com ${alvo.nome}` : atras ? <><b style={{ color: OK }}>{reais(eu.total - atras.total)} na frente.</b> Não deixa voltar.</> : "Na frente de todos"}</p>
      </div>
    </div>
  );
}

export function ListaGuerra({ clas }: { clas: ClaGuerra[] }) {
  return (
    <Cartao style={{ paddingBottom: 4 }}>
      <div className="flex justify-between"><Rotulo>Ranking da guerra</Rotulo><span className="text-[12px]" style={{ color: "#8f887c" }}>total no sábado</span></div>
      <ol className="mt-1.5">
        {clas.map((c) => (
          <li key={c.cla_id} className="flex items-center gap-2.5 py-2.5 border-t -mx-3.5 px-3.5" style={{ borderColor: "#22201a", background: c.meu ? "linear-gradient(90deg,rgba(245,184,0,.16),transparent)" : undefined }}>
            <b className="w-7 text-[16px] font-black tabular-nums" style={{ color: c.posicao === 1 ? OURO : "#8f887c" }}>{c.posicao}º</b><Brasao brasao={c.brasao} nivel={c.nivel} tamanho={38} />
            <p className="flex-1 min-w-0"><b className="block truncate text-[15px] font-extrabold">{c.nome}</b><span className="text-[12px]" style={{ color: "#8f887c" }}>{c.membros} pessoas</span></p>
            <b className="text-[16px] font-black tabular-nums" style={{ color: c.meu ? OURO : "#fff" }}>{reais(c.total)}</b>
          </li>
        ))}
      </ol>
    </Cartao>
  );
}

export function TimeNaGuerra({ guerra }: { guerra: Guerra }) {
  if (guerra.time.length < 2) return null;
  return (
    <Cartao>
      <div className="flex justify-between"><Rotulo>Seu time</Rotulo><span className="text-[12px]" style={{ color: "#8f887c" }}>{guerra.time.filter((t) => t.saiu).length} de {guerra.time.length} já venderam</span></div>
      <ul className="grid grid-cols-4 gap-y-3 mt-3 text-center text-[12px] font-bold">
        {guerra.time.map((t) => <li key={t.user_id} className="grid justify-items-center gap-1"><span className="relative"><X1Avatar url={null} nome={t.nome} size={46} cor={!t.saiu ? "#6b665c" : t.eu ? OURO : OK} />{t.saiu && <span className="absolute -right-1 -bottom-1 w-[18px] h-[18px] rounded-full grid place-items-center" style={{ background: OK, color: "#06200f" }}><Check className="w-3 h-3" strokeWidth={3.6} /></span>}</span>{t.nome}</li>)}
      </ul>
      {guerra.golpes.length > 0 && <ul className="mt-3">{guerra.golpes.map((g, i) => <li key={g.em + i} className="py-2 border-t text-[13.5px]" style={{ borderColor: "#22201a", color: SUAVE }}><b className="text-white">{g.nome}</b> {g.eu && g.valor ? <>vendeu <b style={{ color: OURO }}>{reais(g.valor)}</b></> : "vendeu pro clã"}</li>)}</ul>}
    </Cartao>
  );
}

export function PodioGuerra({ clas }: { clas: ClaGuerra[] }) {
  return (
    <section className="rounded-[18px] border px-3 pt-4 grid grid-cols-3 gap-2 items-end text-center" style={{ borderColor: "#3a2c0a", background: "radial-gradient(120% 70% at 50% 0,rgba(245,181,68,.22),#120d04 62%)" }}>
      {[1, 0, 2].map((i) => { const c = clas[i]; return !c ? <span key={i} /> : (
        <div key={c.cla_id} className="min-w-0">
          {!i && <Crown className="w-7 h-7 mx-auto mb-1" style={{ color: OURO }} fill={OURO} />}
          <div className="grid place-items-center"><Brasao brasao={c.brasao} nivel={c.nivel} tamanho={i ? 56 : 78} nome={c.nome} /></div>
          <p className="text-[13px] font-extrabold leading-tight my-1.5 break-words" style={{ color: c.meu ? OURO : "#fff" }}>{c.nome}</p>
          <div className="rounded-t-[10px] pt-2" style={{ height: [84, 66, 56][i], background: i ? "#24242b" : "linear-gradient(180deg,#5a4208,#241a04)" }}><b className="block text-[17px] font-black leading-tight" style={{ color: i ? "#fff" : OURO }}>{i + 1}º</b><span className="text-[13px] tabular-nums" style={{ color: SUAVE }}>{reais(c.total)}</span></div>
        </div>); })}
    </section>
  );
}

export function PremioADefinir() {
  return <Cartao tom="ouro"><div className="flex items-center gap-3"><span className="w-11 h-11 rounded-[14px] grid place-items-center shrink-0" style={{ background: "linear-gradient(180deg,#ffc63a,#f5b800)", color: "#1a1200" }}><Gift className="w-6 h-6" /></span><div><Rotulo cor={OURO}>Prêmio da guerra</Rotulo><p className="text-[15px] font-extrabold mt-0.5">A definir</p></div></div></Cartao>;
}
