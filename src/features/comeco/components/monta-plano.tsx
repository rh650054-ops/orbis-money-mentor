/* The planning VANT already has (monthly goal and days of work) plus the hour, saved in the same place. */
import { useState } from "react";
import type { PlanoCalculado } from "@/shared/onboarding/plano";
import { reais } from "../lib/dias";
import { emVendas, montarPlano, quantasVendas } from "../lib/plano-do-comeco";
import { Casca, Titulo } from "./casca";
import { Caixa, COR, Fichas, Passador, Rotulo, Vira } from "./pecas";

const SEMANA = ["S", "T", "Q", "Q", "S", "S", "D"];

export function MontaPlano({ preco, onSalvar }: { preco: number; onSalvar: (p: PlanoCalculado) => void }) {
  const [mensal, setMensal] = useState(4800);
  const [dias, setDias] = useState(6);
  const [hora, setHora] = useState(9);
  const plano = montarPlano(mensal, dias, hora);
  return (
    <Casca passo={2} rodape={<button type="button" className="orbis-cta w-full" onClick={() => onSalvar(plano)}>SALVAR MEU PLANO</button>}>
      <Titulo linha="Monta" ouro="o seu plano" />
      <div className="mt-5"><Caixa ouro>
        <div className="text-center"><Rotulo cor={COR.ouro}>Quanto quer fazer por mês?</Rotulo></div>
        <div className="mt-1.5"><Passador nome="meta do mês" valor={mensal} mostrar={reais} onMudar={setMensal} passo={200} min={100} digitar /></div>
      </Caixa></div>
      <div className="mt-2.5"><Caixa>
        <Rotulo>Quantos dias por semana?</Rotulo>
        <div className="mt-2.5"><Fichas nome="Dias por semana" opcoes={[4, 5, 6, 7].map((d) => ({ id: d, texto: String(d) }))} valor={dias} onEscolher={setDias} /></div>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {SEMANA.map((d, i) => (
            <span key={i} className="flex-1 text-center text-[11px] font-extrabold transition-colors duration-300" style={{ color: i < dias ? "#FFE49A" : "#5C574D", transitionDelay: `${i * 35}ms` }}>
              <span className="block h-[5px] mb-1 rounded-full transition-all duration-300" style={{ transitionDelay: `${i * 35}ms`, background: i < dias ? COR.ouro : "#262626", boxShadow: i < dias ? "0 0 10px rgba(245,184,0,.6)" : "none" }} />{d}
            </span>
          ))}
        </div>
      </Caixa></div>
      <div className="mt-2.5"><Caixa>
        <div className="flex items-center gap-3">
          <div className="flex-1"><Rotulo>Que horas começa?</Rotulo></div>
          <div className="w-[170px]"><Passador compacto nome="hora" valor={hora} mostrar={(h) => `${h}h`} onMudar={setHora} min={5} max={22} /></div>
        </div>
      </Caixa></div>
      <div className="mt-3 grid grid-cols-[1.15fr_1fr] gap-2.5">
        <Resultado rotulo="Seu dia" valor={reais(plano.diaria)} apoio={`umas ${emVendas(quantasVendas(plano.diaria, preco))} de ${reais(preco)}`} ouro />
        <Resultado rotulo="Seu ano" valor={reais(plano.ano)} apoio="se manter o ritmo" />
      </div>
    </Casca>
  );
}

function Resultado({ rotulo, valor, apoio, ouro }: { rotulo: string; valor: string; apoio: string; ouro?: boolean }) {
  return (
    <div className="rounded-[18px] px-3 py-3" style={ouro ? { background: "linear-gradient(170deg,#3A2C06,#171104)", border: "1.5px solid rgba(245,184,0,.6)", boxShadow: "0 0 30px rgba(245,184,0,.18)" } : { background: "linear-gradient(170deg,#191919,#0C0C0C)", border: "1px solid rgba(255,255,255,.10)" }}>
      <Rotulo cor={ouro ? COR.ouro : COR.mudo}>{rotulo}</Rotulo>
      <p className="orbis-num mt-1 text-[24px] font-black tracking-[-.03em] leading-tight whitespace-nowrap" style={{ color: ouro ? COR.ouro : "#F4F1EA" }}><Vira texto={valor} /></p>
      <p className="text-[12px] mt-0.5" style={{ color: COR.sub }}>{apoio}</p>
    </div>
  );
}
