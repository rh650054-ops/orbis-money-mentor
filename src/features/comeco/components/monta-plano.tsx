/* "Editar Planejamento" as the second step of the start (Rick, 29/12/2026): the month, which days, hours a day,
   the same maths (week, day, hour) and the start hour. Saved in the same place. */
import { useState } from "react";
import { DIAS_DA_SEMANA, type PlanoCalculado } from "@/shared/onboarding/plano";
import { reais } from "../lib/dias";
import { emVendas, montarPlano, quantasVendas } from "../lib/plano-do-comeco";
import { Casca, Titulo } from "./casca";
import { Horas } from "./horas";
import { Caixa, COR, DESLIGADO, LIGADO, Passador, Rotulo, Vira } from "./pecas";

const LETRA = ["S", "T", "Q", "Q", "S", "S", "D"];
const NOME = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

export function MontaPlano({ preco, onSalvar }: { preco: number; onSalvar: (p: PlanoCalculado) => void }) {
  const [mensal, setMensal] = useState(4800);
  const [dias, setDias] = useState<string[]>(() => DIAS_DA_SEMANA.slice(0, 6));
  const [horas, setHoras] = useState(8);
  const [hora, setHora] = useState(9);
  const plano = montarPlano(mensal, dias.length, hora, { horasDia: horas, dias });
  const folga = 7 - dias.length;
  // one day of work at least, like "Editar Planejamento"
  const marcar = (dia: string) => setDias((d) => (d.includes(dia) ? (d.length > 1 ? d.filter((x) => x !== dia) : d) : DIAS_DA_SEMANA.filter((x) => x === dia || d.includes(x))));
  return (
    <Casca passo={2} rodape={<button type="button" className="orbis-cta w-full" onClick={() => onSalvar(plano)}>SALVAR MEU PLANO</button>}>
      <Titulo linha="Monta" ouro="o seu plano" junto />
      <div className="mt-4"><Caixa ouro>
        <div className="text-center"><Rotulo cor={COR.ouro}>Meta do mês</Rotulo></div>
        <div className="mt-1"><Passador nome="meta do mês" valor={mensal} mostrar={reais} onMudar={setMensal} passo={200} min={100} digitar /></div>
      </Caixa></div>
      <div className="mt-2.5"><Caixa>
        <div className="flex items-baseline justify-between">
          <Rotulo>Quais dias você trabalha?</Rotulo>
          <strong className="text-[13px] font-extrabold" style={{ color: COR.ouro }}><Vira texto={`${dias.length} ${dias.length === 1 ? "dia" : "dias"}`} /></strong>
        </div>
        <div className="mt-2.5 flex gap-1.5" role="group" aria-label="Dias de trabalho">
          {DIAS_DA_SEMANA.map((d, i) => {
            const ligado = dias.includes(d);
            return <button key={d} type="button" aria-label={NOME[i]} aria-pressed={ligado} onClick={() => marcar(d)}
              className={`orbis-press flex-1 min-w-0 h-11 rounded-[13px] text-[15px] font-extrabold ${ligado ? "vant-pula" : ""}`} style={ligado ? LIGADO : DESLIGADO}>{LETRA[i]}</button>;
          })}
        </div>
        <p className="mt-2.5 text-[12px]" style={{ color: COR.sub }}>
          {folga === 0 ? "Sem folga marcada. Cuidado com o fôlego 😅" : `${folga} ${folga === 1 ? "dia" : "dias"} de folga. Folga não quebra sua sequência.`}
        </p>
        <div className="mt-2.5 pt-2.5 flex items-center gap-3" style={{ borderTop: "1px solid rgba(255,255,255,.08)" }}>
          <div className="flex-1"><Rotulo>Horas por dia</Rotulo></div>
          <div className="w-[170px]"><Passador compacto nome="horas por dia" valor={horas} mostrar={(h) => `${h}h`} onMudar={setHoras} min={1} max={16} /></div>
        </div>
      </Caixa></div>
      <div className="mt-2.5 rounded-[20px] px-2 py-3" style={{ background: "linear-gradient(170deg,#3A2C06,#171104)", border: "1.5px solid rgba(245,184,0,.6)", boxShadow: "0 0 30px rgba(245,184,0,.18)" }}>
        <div className="grid grid-cols-[1fr_1.15fr_1fr]">
          <Conta nome="Semanal" valor={reais(plano.semana)} />
          <Conta nome="Diária" valor={reais(plano.diaria)} forte />
          <Conta nome="Por hora" valor={reais(plano.hora)} />
        </div>
        <p className="mt-1.5 text-[12px]" style={{ color: COR.sub }}>O DEFCON usa a diária: umas {emVendas(quantasVendas(plano.diaria, preco))} de {reais(preco)}.</p>
      </div>
      <div className="mt-2.5"><Caixa>
        <Rotulo>Que horas você começa a vender?</Rotulo>
        <div className="mt-2.5"><Horas hora={hora} onMudar={setHora} /></div>
      </Caixa></div>
    </Casca>
  );
}

function Conta({ nome, valor, forte }: { nome: string; valor: string; forte?: boolean }) {
  return (
    <div className="min-w-0 px-1" style={forte ? { borderLeft: "1px solid rgba(245,184,0,.25)", borderRight: "1px solid rgba(245,184,0,.25)" } : undefined}>
      <Rotulo cor={forte ? COR.ouro : COR.mudo}>{nome}</Rotulo>
      <p className={`orbis-num mt-0.5 font-black tracking-[-.03em] leading-tight whitespace-nowrap ${forte ? "text-[24px]" : "text-[18px]"}`} style={{ color: forte ? COR.ouro : "#F4F1EA" }}><Vira texto={valor} /></p>
    </div>
  );
}
