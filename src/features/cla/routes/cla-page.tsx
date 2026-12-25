/* /cla — my clan this week. Without a clan: what it is, and the way in. */
import { useState } from "react";
import { CalendarCheck, Flame, Lock, Shield, Swords, Trophy, UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useClaAoVivo, useClaEstado, useClaPainel, useClaRanking } from "../api/use-cla";
import { Brasao } from "../components/brasao";
import { BotaoChat } from "../components/botao-chat";
import { QueroSerCapitao } from "../components/quero-ser-capitao";
import { ConviteCard } from "../components/convite-card";
import { DisputasCard, disputaDoMes } from "../components/disputas-card";
import { GerirCla } from "../components/gerir-cla";
import { MembrosCard } from "../components/membros-card";
import { Carregando, Cartao, Falhou, OURO, SUAVE, Tela } from "../components/pecas";
import { SemanaCard } from "../components/semana-card";
import { BRASAO_INICIAL } from "../lib/brasao";
import type { EstadoCla } from "../types";

function Competicoes() {
  const navigate = useNavigate();
  return <button type="button" className="x1-btn fantasma" onClick={() => navigate("/competitions")}><Swords className="w-[18px] h-[18px]" />Arena X1 e Competições</button>;
}

const PONTOS = [
  { icone: CalendarCheck, t: "Vocês combinam os dias", s: "o clã decide quantos e quais" },
  { icone: Flame, t: "Ninguém vende sozinho", s: "você vê quem já está na rua" },
  { icone: Trophy, t: "Ranking do mês", s: "as vendas de todos somam juntas" },
];
function SemCla({ estado }: { estado: EstadoCla | null }) {
  const navigate = useNavigate();
  const [pedir, setPedir] = useState(false);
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
        : <>
            <button type="button" className="x1-btn fantasma" onClick={() => setPedir(true)}><Lock className="w-5 h-5" />CRIAR MEU CLÃ</button>
            <p className="text-center text-[13.5px]" style={{ color: SUAVE }}>Por enquanto, só os capitães escolhidos criam. Pra entrar em um clã, espere o convite de um capitão.</p>
          </>}
      <div className="mt-2"><Competicoes /></div>
      <QueroSerCapitao aberta={pedir} onFechar={() => setPedir(false)} />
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
  const aoVivo = useClaAoVivo((estado.data?.cla?.membros ?? 0) >= 2);
  const [gerir, setGerir] = useState(false);

  if (estado.isError || painel.isError) return <Falhou onTentar={() => { void estado.refetch(); void painel.refetch(); }} />;
  if (estado.isLoading || !user || (tem && painel.isLoading)) return <Carregando />;
  if (!tem || !painel.data) return <SemCla estado={estado.data ?? null} />;

  const p = painel.data;
  return (
    <Tela titulo="Meu clã" voltar="/" direita={<>{p.membros.length >= 2 && <BotaoChat />}<button type="button" onClick={() => setGerir(true)} className="h-11 px-2 text-[13px] font-extrabold" style={{ color: OURO }}>Gerir</button></>}
      rodape={<button type="button" className="x1-btn vermelho" onClick={() => navigate("/daily-goals")}><Flame className="w-5 h-5" />VENDER E SOMAR PRO CLÃ</button>}>
      <SemanaCard painel={p} />
      {p.membros.length < 2 && (
        <Cartao tom="coral"><p className="text-[15px] font-extrabold">Falta 1 pessoa pro clã valer</p><p className="text-[13px] mt-1 mb-3" style={{ color: SUAVE }}>Com 2, vocês entram no ranking do mês.</p>
          <button type="button" className="x1-btn ouro" onClick={() => navigate("/cla/chamar")}><UserPlus className="w-5 h-5" />CHAMAR MEU TIME</button></Cartao>
      )}
      <DisputasCard itens={[disputaDoMes(ranking.data, p.hoje)]} />
      <MembrosCard painel={p} aoVivo={aoVivo.data} />
      <GerirCla arena painel={p} aberta={gerir} onFechar={() => setGerir(false)} />
    </Tela>
  );
}
