/* The start hour of "Editar Planejamento": four shortcuts and "outro horário" with all the others. */
import { useState } from "react";
import { DESLIGADO, LIGADO } from "./pecas";

const ATALHOS = [7, 8, 9, 10];
const TODAS = Array.from({ length: 18 }, (_, i) => i + 5);

export function Horas({ hora, onMudar }: { hora: number | null; onMudar: (h: number) => void }) {
  const [todas, setTodas] = useState(false);
  const horas = hora != null && !ATALHOS.includes(hora) ? [...ATALHOS.slice(0, 3), hora] : ATALHOS;
  const escolher = (h: number) => { onMudar(h); setTodas(false); };
  return (
    <>
      <div className="grid grid-cols-5 gap-2" role="group" aria-label="Hora">
        {horas.map((h) => (
          <button key={h} type="button" aria-pressed={h === hora} onClick={() => escolher(h)}
            className={`orbis-press orbis-num h-12 rounded-[13px] text-[16px] font-extrabold ${h === hora ? "vant-pula" : ""}`} style={h === hora ? LIGADO : DESLIGADO}>{h}h</button>
        ))}
        <button type="button" aria-expanded={todas} onClick={() => setTodas((v) => !v)}
          className="orbis-press h-12 rounded-[13px] text-[11.5px] font-extrabold leading-tight" style={DESLIGADO}>outro<br />horário</button>
      </div>
      {todas && (
        <div className="mt-2 grid grid-cols-6 gap-2">
          {TODAS.map((h) => (
            <button key={h} type="button" onClick={() => escolher(h)}
              className="orbis-press orbis-num h-11 rounded-[12px] text-[14px] font-bold" style={h === hora ? LIGADO : DESLIGADO}>{h}h</button>
          ))}
        </div>
      )}
    </>
  );
}
