/* "Que dia você volta?": only the days this person works, and the hour. */
import { useState } from "react";
import { Caixa, Casca, DESLIGADO, Fantasma, Horas, LIGADO, Rotulo, Titulo, diaDeVenda } from "@/features/comeco";
import type { Volta } from "../types";

export function OutroDia({ v, chama, salvando, onMarcar, onVoltar }: { v: Volta; /** this phone will really be called */ chama: boolean; salvando: boolean; onMarcar: (dia: string, hora: number) => void; onVoltar: () => void }) {
  const [dia, setDia] = useState(v.volta && v.dias.includes(v.volta.dia) ? v.volta.dia : v.dias[0] ?? "");
  const [hora, setHora] = useState(v.volta?.hora ?? v.hora);
  return (
    <Casca rodape={
      <>
        <button type="button" className="orbis-cta w-full disabled:opacity-40" disabled={!dia || salvando} onClick={() => onMarcar(dia, hora)}>COMBINADO</button>
        <Fantasma onClick={onVoltar}>voltar</Fantasma>
      </>
    }>
      <div className="mb-2"><Rotulo cor="#F5B800">Sem pressa</Rotulo></div>
      <Titulo linha="Que dia" ouro="você volta?" />
      <div className="mt-6 grid grid-cols-3 gap-2" role="group" aria-label="Dia">
        {v.dias.map((data) => { const d = diaDeVenda(v.hoje, data); return (
          <button key={data} type="button" aria-pressed={data === dia} onClick={() => setDia(data)} className={`orbis-press h-[62px] rounded-[16px] ${data === dia ? "vant-pula" : ""}`} style={data === dia ? LIGADO : DESLIGADO}>
            <small className="block text-[11px] font-semibold">{d.quando === "amanhã" ? "amanhã" : d.semana}</small>
            <b className="block text-[15px] font-extrabold">{d.data.slice(8)}/{d.data.slice(5, 7)}</b>
          </button>
        ); })}
      </div>
      <p className="mt-7 mb-2.5 text-left text-[14.5px] font-bold">Que horas você começa?</p>
      <Horas hora={hora} onMudar={setHora} />
      <div className="mt-6"><Caixa ouro><p className="text-[14.5px] leading-snug">{chama ? <>Às <b>{hora}h</b> eu te chamo. Até lá, nenhum aviso.</> : <>Fica marcado pras <b>{hora}h</b>. Até lá, sem cobrança.</>}</p></Caixa></div>
    </Casca>
  );
}
