/* /cla — my clan this week. Without a clan: what it is, and the way in. */
import { useState } from "react";
import { CalendarCheck, Flame, Shield, Swords, Trophy, UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { TEM_X1 } from "@/app/so-web";
import { useAuth } from "@/hooks/useAuth";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { useClaEstado, useClaPainel, useClaRanking } from "../api/use-cla";
import { Brasao } from "../components/brasao";
import { ConviteCard } from "../components/convite-card";
import { GerirCla } from "../components/gerir-cla";
import { MembrosCard } from "../components/membros-card";
import { MesCard } from "../components/mes-card";
import { MolduraCard } from "../components/moldura-card";
import { Carregando, Cartao, Falhou, OURO, SUAVE, Tela } from "../components/pecas";
import { SemanaCard } from "../components/semana-card";
import { BRASAO_INICIAL } from "../lib/brasao";
import { aindaRepoe, faltasDe } from "../lib/semana";
import type { EstadoCla } from "../types";

function Competicoes() {
  const navigate = useNavigate();
  if (!TEM_X1) return null; // the iPhone app has no Arena X1
  return <button type="button" className="x1-btn fantasma" onClick={() => navigate("/competitions")}><Swords className="w-[18px] h-[18px]" />Arena X1 e Competições</button>;
}

const PONTOS = [
  { icone: CalendarCheck, t: "Vocês combinam os dias", s: "o clã decide quantos e quais" },
  { icone: Flame, t: "Ninguém vende sozinho", s: "você vê quem já está na rua" },
  { icone: Trophy, t: "Ranking do mês", s: "as vendas de todos somam juntas" },
];
function SemCla({ estado }: { estado: EstadoCla | null }) {
  const navigate = useNavigate();
  return (
    <Tela titulo="Clã" voltar="/">
      {estado?.convites.map((c) => <ConviteCard key={c.id} convite={c} />)}
      <div className="text-center py-4">
        <div className="grid place-items-center x1-slam"><Brasao brasao={BRASAO_INICIAL} tamanho={130} /></div>
        <p className="text-[24px] font-black leading-tight mt-4">Seu time de rua, com brasão e ranking</p>
        <p className="text-[14px] mt-1.5" style={{ color: SUAVE }}>De 2 a 8 vendedores. Com 2, o clã já vale.</p>
      </div>
      <Cartao style={{ paddingBlock: 6 }}>
        {PONTOS.map(({ icone: Icone, t, s }) => (
          <div key={t} className="flex items-center gap-3 py-2.5"><Icone className="w-[22px] h-[22px] shrink-0" style={{ color: OURO }} /><p><b className="block text-[15px] font-extrabold">{t}</b><span className="text-[12.5px]" style={{ color: "#8f887c" }}>{s}</span></p></div>
        ))}
      </Cartao>
      {estado?.pode_criar
        ? <button type="button" className="x1-btn ouro" onClick={() => navigate("/cla/novo")}><Shield className="w-5 h-5" />CRIAR MEU CLÃ</button>
        : <p className="text-center text-[13.5px]" style={{ color: SUAVE }}>Os primeiros clãs estão em teste. Por enquanto, entra quem recebe convite.</p>}
      <div className="mt-2"><Competicoes /></div>
    </Tela>
  );
}

export default function ClaPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const estado = useClaEstado(user?.id);
  const tem = !!estado.data?.cla;
  const painel = useClaPainel(tem);
  const ranking = useClaRanking(tem);
  const [gerir, setGerir] = useState(false);

  if (estado.isError || painel.isError) return <Falhou onTentar={() => { void estado.refetch(); void painel.refetch(); }} />;
  if (estado.isLoading || !user || (tem && painel.isLoading)) return <Carregando />;
  if (!tem || !painel.data) return <SemCla estado={estado.data ?? null} />;

  const p = painel.data;
  const eu = p.membros.find((m) => m.eu);
  const minhasFaltas = eu ? faltasDe(eu, p) : 0;
  const semVoto = p.membros.filter((m) => !m.votou).length;
  return (
    <Tela titulo="Meu clã" voltar="/" direita={<button type="button" onClick={() => setGerir(true)} className="h-11 px-2 text-[13px] font-extrabold" style={{ color: OURO }}>Gerir</button>}
      rodape={<button type="button" className="x1-btn vermelho" onClick={() => navigate("/daily-goals")}><Flame className="w-5 h-5" />VENDER E SOMAR PRO CLÃ</button>}>
      <SemanaCard painel={p} />
      {p.membros.length < 2 ? (
        <Cartao tom="coral"><p className="text-[15px] font-extrabold">Falta 1 pessoa pro clã valer</p><p className="text-[13px] mt-1 mb-3" style={{ color: SUAVE }}>Com 2, vocês entram no ranking do mês.</p>
          <button type="button" className="x1-btn ouro" onClick={() => navigate("/cla/chamar")}><UserPlus className="w-5 h-5" />CHAMAR MEU TIME</button></Cartao>
      ) : (
        <button type="button" onClick={() => navigate("/cla/pacto")} className="rounded-[20px] border p-3.5 text-left flex items-center gap-3 active:scale-[.98] transition-transform" style={{ borderColor: semVoto ? "rgba(245,184,0,.45)" : "#22201a", background: "#0e0e10" }}>
          <CalendarCheck className="w-6 h-6 shrink-0" style={{ color: OURO }} />
          <span className="flex-1"><b className="block text-[15px] font-extrabold">Pacto da semana</b><span className="block text-[13px]" style={{ color: SUAVE }}>{eu && !eu.votou ? "Você ainda não escolheu seus dias" : semVoto ? `${semVoto === 1 ? "Falta 1 pessoa" : `Faltam ${semVoto} pessoas`} escolher` : "Todo mundo já escolheu"}</span></span>
        </button>
      )}
      {minhasFaltas > 0 && eu && aindaRepoe(eu, p) && (
        <Cartao tom="coral"><p className="text-[15px] font-extrabold">Ainda dá pra repor</p><p className="text-[13px] mt-1" style={{ color: SUAVE }}>{minhasFaltas === 1 ? "Um dia do pacto ficou sem venda." : `${minhasFaltas} dias do pacto ficaram sem venda.`} Saia num dia de folga até sexta e o pacto fica cumprido.</p></Cartao>
      )}
      {ranking.data && <MesCard ranking={ranking.data} hoje={getBrazilDate()} />}
      <MembrosCard painel={p} />
      <MolduraCard brasao={p.cla.brasao} nivel={p.cla.nivel} semanas={p.cla.semanas} />
      {p.membros.length > 1 && p.membros.length < 8 && <button type="button" className="x1-btn fantasma" onClick={() => navigate("/cla/chamar")}><UserPlus className="w-[18px] h-[18px]" />Chamar mais gente</button>}
      <Competicoes />
      <GerirCla painel={p} aberta={gerir} onFechar={() => setGerir(false)} />
    </Tela>
  );
}
