/* TEMPORARY: every new screen with invented numbers, only on preview links. Removed before the merge. */
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CorridaRanking, corridaDeExemplo, prepararSom } from "@/features/corrida-ranking";
import { montarPlano } from "../lib/plano-do-comeco";
import { comecoKeys } from "../api/use-comeco";
import { ComecoCard } from "../components/comeco-card";
import { ComecoNovo } from "../components/comeco-novo";
import { CustoDoDia } from "../components/custo-do-dia";
import { Dia1Feito, MelhorHora } from "../components/dia-feito";
import { FimDoTreino } from "../components/fim-do-treino";
import { OfertaPrincipal, UltimoDia } from "../components/ofertas";
import { PedirAviso } from "../components/pedir-aviso";
import { SeuDiaCard } from "../components/seu-dia-card";
import { DiaExtra, VendasGuardadas } from "../components/teste-encerrado";
import type { EstadoComeco, ResumoComeco } from "../types";

const U = "teste-visual";
const estado: EstadoComeco = { pode_marcar: true, novo: true, hoje: "2026-12-28", cadastro: "2026-12-28", fim: "2026-12-31", chave: null, combinado: null };
const marcado: EstadoComeco = { ...estado, pode_marcar: false, combinado: { dia: "2026-12-29", hora: 9, tem_aviso: false } };
const r1: ResumoComeco = { hoje: "2026-12-29", fim: "2026-12-31", assinante: false, dias_vendidos: 1, vendido: 170, vendido_hoje: 170, gasto: 40, gasto_hoje: 40, vendas: 17, no_pix: 9, abordagens_hoje: 0, lugar: 130, horas: [{ hora: 9, total: 30 }, { hora: 10, total: 40 }, { hora: 11, total: 70 }, { hora: 12, total: 20 }, { hora: 14, total: 10 }], pode_dia_extra: false };
const r2: ResumoComeco = { ...r1, hoje: "2026-12-30", dias_vendidos: 2, vendido: 370, vendido_hoje: 200, gasto: 80, vendas: 37, no_pix: 22, lugar: 109 };
const nada = () => undefined;

export default function TesteComecoPage() {
  const [p] = useSearchParams();
  const qc = useQueryClient();
  const [log, setLog] = useState("");
  const t = p.get("tela") ?? "";
  qc.setQueryDefaults(comecoKeys.all, { staleTime: Infinity, refetchOnMount: false, refetchOnWindowFocus: false });
  qc.setQueryData(comecoKeys.byUser(U), t === "cartao" ? estado : marcado);
  qc.setQueryData(comecoKeys.list({ q: "resumo", userId: U }), { ...r2, vendido_hoje: 0, hoje: "2026-12-30" });
  qc.setQueryData(comecoKeys.list({ q: "plano", userId: U }), montarPlano(4800, 6, 9));
  if (!window.location.hostname.endsWith(".vercel.app")) return null;
  const telas: Record<string, JSX.Element> = {
    comeco: <ComecoNovo userId={U} estado={estado} fixar={null} onPasso={nada} onTreino={setLog} />,
    aviso: <PedirAviso quando="amanhã às 9h" aviso={{ titulo: "Hoje é o dia que você marcou", corpo: "Você começa às 9h. Meta de R$ 200. Toca pra abrir pronto.", url: "/" }} pedir={() => Promise.resolve("negado")} onResposta={nada} />,
    treino: <FimDoTreino userId={U} estado={marcado} depois="marcado" preco={10} onVender={nada} onInicio={nada} />,
    valer: <FimDoTreino userId={U} estado={marcado} depois="agora" preco={10} onVender={nada} onInicio={nada} />,
    custo: <CustoDoDia onPronto={nada} />,
    corrida: <CorridaRanking corrida={corridaDeExemplo(170)} porVenda={10} onFim={nada} />,
    liga: <CorridaRanking corrida={corridaDeExemplo(4350, 57, 41)} porVenda={10} onFim={nada} />,
    desce: <CorridaRanking corrida={corridaDeExemplo(170, 124, 130)} porVenda={10} onFim={nada} />,
    dia1: <Dia1Feito resumo={r1} contexto={{ diaria: 200, lugarAntes: null, abriu: [], temPlano: true }} hora={9} onPronto={() => Promise.resolve()} />,
    hora: <MelhorHora resumo={r2} onContinuar={nada} />,
    oferta: <OfertaPrincipal resumo={r2} onDepois={nada} />,
    ultimo: <UltimoDia resumo={r2} metaMensal={4800} onPlano={nada} onDepois={nada} />,
    cartao: <div className="min-h-screen bg-black p-3 text-[#F4F1EA] space-y-4"><ComecoCard userId={U} diaria={200} vendidoHoje={0} /></div>,
    seudia: <div className="min-h-screen bg-black p-3 text-[#F4F1EA] space-y-4"><SeuDiaCard userId={U} diaria={200} /></div>,
    extra: <div className="min-h-screen bg-black p-5 text-[#F4F1EA]"><DiaExtra userId={U} onPlanos={nada} onLiberado={nada} /></div>,
    guardadas: <div className="min-h-screen bg-black p-5 text-[#F4F1EA]"><VendasGuardadas resumo={r2} /></div>,
  };
  if (!t) {
    const nomes: [string, string][] = [["comeco", "Quiz do começo"], ["aviso", "Pedir aviso"], ["valer", "Agora é pra valer"], ["custo", "Custo do dia"], ["corrida", "Ranking: subindo"], ["liga", "Ranking: mudando de liga"], ["desce", "Ranking: descendo"], ["treino", "Fim do treino inteiro"], ["dia1", "Dia 1 feito"], ["hora", "Melhor hora"]];
    return (
      <div className="min-h-screen bg-black text-[#F4F1EA] px-6 py-16 space-y-3">
        <p className="text-[24px] font-black mb-5">Telas de teste</p>
        {nomes.map(([id, nome]) => <Link key={id} to={`/teste-comeco?tela=${id}`} onClick={() => prepararSom()} className="block rounded-[16px] px-4 py-4 text-[17px] font-bold" style={{ background: "#141414", border: "1px solid rgba(245,184,0,.35)" }}>{nome}</Link>)}
      </div>
    );
  }
  if (log) return (
    <div className="min-h-screen bg-black text-[#F4F1EA] px-6 py-16 text-center">
      <p className="text-[20px] font-black mb-6">Daqui abre o DEFCON com o treino.</p>
      <Link to="/teste-comeco" onClick={() => setLog("")} className="font-bold underline">voltar pras telas de teste</Link>
    </div>
  );
  // nobody is signed in here, so the "could not save" notice is only noise
  return <><style>{'[aria-label^="Notifications"]{display:none!important}'}</style>{telas[t] ?? null}</>;
}
