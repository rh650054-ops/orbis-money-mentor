/* The planning VANT already has (monthly goal and days of work) plus the hour, saved in the same place. */
import { useState } from "react";
import type { PlanoCalculado } from "@/shared/onboarding/plano";
import { reais } from "../lib/dias";
import { emVendas, montarPlano, quantasVendas } from "../lib/plano-do-comeco";
import { Casca, Titulo } from "./casca";
import { Fichas, Passador, Rotulo } from "./pecas";

export function MontaPlano({ preco, onSalvar }: { preco: number; onSalvar: (p: PlanoCalculado) => void }) {
  const [mensal, setMensal] = useState(4800);
  const [dias, setDias] = useState(6);
  const [hora, setHora] = useState(9);
  const plano = montarPlano(mensal, dias, hora);
  return (
    <Casca passo={2} rodape={<button type="button" className="orbis-cta w-full" onClick={() => onSalvar(plano)}>SALVAR MEU PLANO</button>}>
      <Titulo linha="Monta" ouro="o seu plano" />
      <div className="mt-7 space-y-6 text-left">
        <div className="space-y-2.5">
          <Rotulo>Quanto quer fazer por mês?</Rotulo>
          <Passador nome="meta do mês" valor={mensal} mostrar={reais} onMudar={setMensal} passo={200} min={100} digitar />
        </div>
        <div className="space-y-2.5">
          <Rotulo>Quantos dias por semana?</Rotulo>
          <Fichas nome="Dias por semana" opcoes={[4, 5, 6, 7].map((d) => ({ id: d, texto: String(d) }))} valor={dias} onEscolher={setDias} />
        </div>
        <div className="space-y-2.5">
          <Rotulo>Que horas começa a vender?</Rotulo>
          <Passador nome="hora" valor={hora} mostrar={(h) => `${h}h`} onMudar={setHora} min={5} max={22} />
        </div>
        <p className="rounded-[16px] px-4 py-3 text-[15px] leading-snug" style={{ background: "rgba(245,184,0,.10)", border: "1px solid rgba(245,184,0,.4)", color: "#D4CDBD" }}>
          Dá <b style={{ color: "#F5B800" }}>{reais(plano.diaria)} por dia</b>, umas {emVendas(quantasVendas(plano.diaria, preco))} de {reais(preco)}.
        </p>
      </div>
    </Casca>
  );
}
