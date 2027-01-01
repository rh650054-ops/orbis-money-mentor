/* /cla/ranking — the month of the clans: one ranking, biggest total first. */
import { DepoisDaPermissao } from "@/features/consentimento-ia";
import { useState } from "react";
import { Swords } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { useClaMissoes, useClaRanking } from "../api/use-cla";
import { AlvoCard, ListaClas, MissoesCard } from "../components/ranking-corpo";
import { DiasRestantes, PodioClas, TemporadaCard } from "../components/ranking-topo";
import { DenunciarNome } from "../components/denunciar-nome";
import { Carregando, Cartao, Falhou, SUAVE, Tela } from "../components/pecas";
import { SubiuLiga } from "../components/subiu-liga";
import { nomeDoMes } from "../lib/liga";
import { guardarLiga, ligaNova } from "../lib/liga-vista";

export default function RankingClasPage() {
  const navigate = useNavigate();
  const hoje = getBrazilDate();
  const ranking = useClaRanking(true);
  const missoes = useClaMissoes(true);
  const [fechada, setFechada] = useState<number | null>(null);
  if (ranking.isError) return <Falhou onTentar={() => void ranking.refetch()} />;
  if (!ranking.data) return <Carregando />;
  const r = ranking.data, eu = r.find((c) => c.meu);
  const nova = eu ? ligaNova(eu.cla_id, hoje.slice(0, 7), eu.total) : null;
  return (
    <Tela titulo="Ranking dos clãs" voltar="/cla" direita={<DiasRestantes hoje={hoje} />}
      rodape={eu ? <button type="button" className="x1-btn vermelho" onClick={() => navigate("/daily-goals")}><Swords className="w-5 h-5" />ATACAR · VENDER</button> : undefined}>
      {eu ? <TemporadaCard eu={eu} de={r.length} hoje={hoje} /> : (
        <Cartao className="text-center"><p className="text-[15px] font-extrabold">Seu clã entra no ranking com 2 pessoas</p><p className="text-[13px] mt-1" style={{ color: SUAVE }}>Chame mais uma e as vendas de vocês começam a somar.</p></Cartao>
      )}
      {r.length >= 2 && <PodioClas ranking={r} />}
      <AlvoCard ranking={r} />
      {missoes.data && eu && <MissoesCard m={missoes.data} mes={nomeDoMes(hoje)} />}
      <ListaClas ranking={r} />
      <p className="text-center text-[12.5px]" style={{ color: "#8f887c" }}>Vale o total vendido no mês. Dia 1º, todos recomeçam.</p>
      <DenunciarNome clas={r.filter((c) => !c.meu)} />
      {eu && nova !== null && nova !== fechada && <DepoisDaPermissao><SubiuLiga nivel={nova} brasao={eu.brasao} total={eu.total} mes={nomeDoMes(hoje)} onFechar={() => { guardarLiga(eu.cla_id, hoje.slice(0, 7), nova); setFechada(nova); }} /></DepoisDaPermissao>}
    </Tela>
  );
}
