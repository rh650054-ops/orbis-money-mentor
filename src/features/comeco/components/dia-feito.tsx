/* End of a day: day 1 shows the plan of day 2; from day 2 on, the best hour as the prize. */
import { useState } from "react";
import { reais } from "../lib/dias";
import type { ContextoDoDia } from "../lib/fechamento";
import { listaDoDia, melhorHora } from "../lib/fechamento";
import type { ResumoComeco } from "../types";
import { Trophy } from "lucide-react";
import { Casca, Medalha, Titulo } from "./casca";
import { Caixa, COR, Linha, Rotulo, Tarefa } from "./pecas";

export function Dia1Feito({ resumo, contexto, hora, onPronto }: { resumo: ResumoComeco; contexto: ContextoDoDia; hora: number | null; onPronto: () => Promise<void> }) {
  const [saindo, setSaindo] = useState(false);
  // tomorrow nothing is done yet: the list shows open
  const { fazer, testar } = listaDoDia({ ...resumo, vendido_hoje: 0, abordagens_hoje: 0 }, { ...contexto, lugarAntes: null, abriu: [] });
  const quando = hora ? `amanhã, ${hora}h` : "amanhã";
  return (
    <Casca rodape={<button type="button" className="orbis-cta w-full disabled:opacity-60" disabled={saindo} onClick={() => { setSaindo(true); void onPronto(); }}>COMBINADO{hora ? `, AMANHÃ ${hora}H` : ""}</button>}>
      <Rotulo cor={COR.ok}>Dia 1 feito</Rotulo>
      <div className="mt-2 first-letter:uppercase"><Titulo linha={`${quando[0]?.toUpperCase()}${quando.slice(1)}:`} ouro="seu dia 2" /></div>
      <div className="mt-6 space-y-2 text-left orbis-stagger">
        <Rotulo cor={COR.ouro}>O que fazer</Rotulo>
        {fazer.map((i) => <Tarefa key={i.id} item={i} />)}
        <div className="pt-3"><Rotulo cor={COR.ouro}>O que testar</Rotulo></div>
        {testar.map((i) => <Tarefa key={i.id} item={i} />)}
      </div>
      <div className="mt-4"><Caixa ouro><Rotulo cor={COR.ouro}>Você ganha no fim do dia 2</Rotulo><p className="text-[17px] font-extrabold mt-1">Sua melhor hora de venda</p></Caixa></div>
    </Casca>
  );
}

export function MelhorHora({ resumo, onContinuar }: { resumo: ResumoComeco; onContinuar: () => void }) {
  const melhor = melhorHora(resumo);
  const maior = Math.max(1, ...resumo.horas.map((h) => h.total));
  return (
    <Casca rodape={<button type="button" className="orbis-cta w-full" onClick={onContinuar}>CONTINUAR</button>}>
      <Medalha><Trophy size={46} strokeWidth={2.1} /></Medalha>
      <div className="mt-5"><Rotulo cor={COR.ok}>Dia {resumo.dias_vendidos} feito</Rotulo></div>
      <div className="mt-2">{melhor != null ? <Titulo linha="Sua melhor hora" ouro={`é às ${melhor}h`} /> : <Titulo linha="Mais um dia" ouro="na conta" />}</div>
      {melhor != null && (
        <div className="mt-6"><Caixa ouro>
          <div className="flex items-end gap-1.5 h-[120px]" role="img" aria-label={`Vendas por hora. A maior foi às ${melhor}h.`}>
            {resumo.horas.map((h, i) => <span key={h.hora} className="orbis-rise flex-1 rounded-t-[6px]" style={{ height: `${Math.max(6, (100 * h.total) / maior)}%`, animationDelay: `${0.25 + i * 0.08}s`, background: h.hora === melhor ? "linear-gradient(180deg,#FFE49A,#F5B800)" : "#3A3833", boxShadow: h.hora === melhor ? "0 0 26px rgba(245,184,0,.55)" : undefined }} />)}
          </div>
          <div className="flex gap-1.5 mt-1.5 text-center text-[11px]" style={{ color: COR.mudo }}>
            {resumo.horas.map((h) => <span key={h.hora} className="flex-1 orbis-num" style={h.hora === melhor ? { color: COR.ouro, fontWeight: 800 } : undefined}>{h.hora}h</span>)}
          </div>
        </Caixa></div>
      )}
      <div className="mt-3"><Caixa>
        <Linha nome={`Vendeu em ${resumo.dias_vendidos} dias`} valor={reais(resumo.vendido)} cor={COR.ouro} />
        <Linha nome={`Sobrou em ${resumo.dias_vendidos} dias`} valor={reais(resumo.vendido - resumo.gasto)} cor={resumo.gasto > resumo.vendido ? COR.ruim : COR.ok} />
      </Caixa></div>
    </Casca>
  );
}
