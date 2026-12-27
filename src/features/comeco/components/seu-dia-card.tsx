/* Início of a new account during the free days: what to do today and what to try (it takes the place of
   "Missão do dia"). From the 2nd day on it comes with the list of the day before. */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { podeMostrarAssinatura } from "@/shared/lib/cobranca-loja";
import { useComeco, useResumoDoComeco } from "../api/use-comeco";
import { reais } from "../lib/dias";
import { listaDoDia } from "../lib/fechamento";
import { lugarGuardado, marcarTestado, testados } from "../lib/memoria";
import { COR, Rotulo, Tarefa } from "./pecas";

export function SeuDiaCard({ userId, diaria }: { userId: string; diaria: number }) {
  const navigate = useNavigate();
  const { data: estado } = useComeco(userId);
  const { data: r } = useResumoDoComeco(userId, !!estado?.novo);
  const [abriu, setAbriu] = useState(() => testados(userId));
  if (!r || r.assinante || (r.fim != null && r.hoje > r.fim)) return null;
  const primeiro = r.dias_vendidos === 0;
  const vendeuHoje = r.vendido_hoje > 0;
  // the day being sold counts as today: 2 days sold with sales today = day 2
  const dia = r.dias_vendidos + (vendeuHoje ? 0 : 1);
  const { fazer, testar } = listaDoDia(r, { diaria, lugarAntes: lugarGuardado(userId), abriu, temPlano: podeMostrarAssinatura() });
  const itens = primeiro || dia === 1 ? fazer.slice(0, 1) : [...fazer, ...testar];
  const feitos = itens.filter((i) => i.feito).length;
  const ontem = r.vendido - r.gasto;
  return (
    <section aria-label="Seu dia" className="orbis-card-in rounded-[20px] p-4" style={{ background: "linear-gradient(170deg,#1a1305,#0e0e10 70%)", border: "1px solid rgba(245,184,0,.38)" }}>
      <div className="flex items-center justify-between gap-2">
        <Rotulo cor={COR.ouro}>Seu dia {dia}</Rotulo>
        {itens.length > 1 && <span className="text-[12px] font-bold" style={{ color: COR.sub }}>{feitos} de {itens.length} feitos</span>}
      </div>
      <p className="font-display text-[18px] font-extrabold leading-tight mt-1.5">
        {primeiro ? "Falta só a primeira venda." : vendeuHoje ? "Bora fechar a lista?" : ontem > 0 ? `Até agora sobrou ${reais(ontem)}. Bora passar?` : "Bora pra mais um dia?"}
      </p>
      <div className="mt-3 space-y-1.5">
        {itens.map((i) => <Tarefa key={i.id} item={i} onIr={(x) => { marcarTestado(userId, x.id); setAbriu(testados(userId)); if (x.rota) navigate(x.rota); }} />)}
      </div>
      <button type="button" onClick={() => navigate(primeiro ? "/defcon?primeiro=1" : "/defcon")} className="orbis-cta w-full mt-3" style={{ height: 50 }}>{vendeuHoje ? "ABRIR O DEFCON" : "COMEÇAR"}</button>
    </section>
  );
}
