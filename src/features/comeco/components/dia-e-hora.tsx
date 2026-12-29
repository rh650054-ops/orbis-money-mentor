/* "Que dia você vai vender?": day (inside the free trial) + start hour. */
import { useState } from "react";
import type { DiaDeVenda } from "../lib/dias";
import { curto, diasQueSobram, fimDoTeste, reais } from "../lib/dias";
import { Casca, Fantasma, Titulo } from "./casca";

const ATALHOS = [7, 8, 9, 10];
const TODAS = Array.from({ length: 18 }, (_, i) => i + 5);
const LIGADO = { background: "linear-gradient(180deg,#FFC63A,#F5B800)", color: "#1A1200", boxShadow: "0 4px 0 #B88700" };
const DESLIGADO = { background: "#101010", border: "1px solid rgba(255,255,255,.12)", color: "#B9B3A6" };

interface Props {
  dias: DiaDeVenda[];
  cadastro: string;
  diaria: number;
  data: string | null;
  hora: number | null;
  onMarcar: (data: string, hora: number) => void;
  onAgora?: () => void;
  /** changing an already marked day: the end of the test stays where it was */
  fimMarcado?: string;
  salvando?: boolean;
  onDepois?: () => void;
  textoDepois?: string;
}

export function DiaEHora({ dias, cadastro, diaria, data: dataInicial, hora: horaInicial, onMarcar, onAgora, fimMarcado, salvando = false, onDepois, textoDepois = "marcar depois" }: Props) {
  const [data, setData] = useState(dataInicial ?? dias[0]?.data ?? "");
  const [hora, setHora] = useState(horaInicial);
  const [todas, setTodas] = useState(false);
  const dia = dias.find((d) => d.data === data);
  const sobram = dia ? diasQueSobram(cadastro, dia.data) : 0;
  const fim = dia ? fimDoTeste(cadastro, dia.data) : "";
  const horas = hora != null && !ATALHOS.includes(hora) ? [...ATALHOS.slice(0, 3), hora] : ATALHOS;

  return (
    <Casca rodape={
      <>
        <button type="button" className="orbis-cta w-full disabled:opacity-40" disabled={hora == null || !dia || salvando}
          onClick={() => { if (dia && hora != null) onMarcar(dia.data, hora); }}>
          {hora == null ? "ESCOLHE A HORA" : "MARCAR MEU DIA"}
        </button>
        {onAgora && <Fantasma claro onClick={onAgora}>Vou vender agora</Fantasma>}
        {onDepois && <Fantasma onClick={onDepois}>{textoDepois}</Fantasma>}
      </>
    }>
      <p className="text-[10.5px] font-extrabold uppercase tracking-[.18em] mb-2" style={{ color: "#7E7869" }}>Seu primeiro dia</p>
      <Titulo linha="Que dia você" ouro="vai vender?" />
      <div className="mt-6 grid grid-cols-4 gap-2" role="group" aria-label="Dia">
        {dias.map((d) => (
          <button key={d.data} type="button" aria-pressed={d.data === data} onClick={() => setData(d.data)}
            className="orbis-press h-[58px] rounded-[14px]" style={d.data === data ? LIGADO : DESLIGADO}>
            <small className="block text-[11px] font-semibold">{d.quando}</small>
            <b className="block text-[15px] font-extrabold">{d.curto}</b>
          </button>
        ))}
      </div>
      <p className="mt-7 mb-2.5 text-left text-[14.5px] font-bold">Que horas você começa?</p>
      <div className="grid grid-cols-5 gap-2" role="group" aria-label="Hora">
        {horas.map((h) => (
          <button key={h} type="button" aria-pressed={h === hora} onClick={() => { setHora(h); setTodas(false); }}
            className="orbis-press orbis-num h-12 rounded-[13px] text-[16px] font-extrabold" style={h === hora ? LIGADO : DESLIGADO}>{h}h</button>
        ))}
        <button type="button" aria-expanded={todas} onClick={() => setTodas((v) => !v)}
          className="orbis-press h-12 rounded-[13px] text-[11.5px] font-extrabold leading-tight" style={DESLIGADO}>outro<br />horário</button>
      </div>
      {todas && (
        <div className="mt-2 grid grid-cols-6 gap-2">
          {TODAS.map((h) => (
            <button key={h} type="button" onClick={() => { setHora(h); setTodas(false); }}
              className="orbis-press orbis-num h-11 rounded-[12px] text-[14px] font-bold" style={h === hora ? LIGADO : DESLIGADO}>{h}h</button>
          ))}
        </div>
      )}
      <div className="mt-6 rounded-[16px] px-4 py-3 text-left" style={{ background: "rgba(245,184,0,.10)", border: "1px solid rgba(245,184,0,.4)" }}>
        <div className="flex items-center">
          <span className="flex-1 text-[14px]" style={{ color: "#B9B3A6" }}>Sua meta de {dia?.semana}</span>
          <strong className="orbis-num text-[21px] font-extrabold" style={{ color: "#F5B800" }}>{reais(diaria)}</strong>
        </div>
        {dia && (
          <p className="mt-2 pt-2 text-[13.5px] leading-snug" style={{ color: "#D4CDBD", borderTop: "1px solid rgba(245,184,0,.2)" }}>
            {fimMarcado ? <>Seu teste grátis continua até <b>{curto(fimMarcado)}</b>, às 23:59.</>
              : sobram >= 3 ? <>Seus 3 dias grátis: de <b>{dia.curto}</b> até <b>{curto(fim)}</b>, às 23:59.</>
              : <>Marcando aqui, {sobram === 1 ? "sobra só 1 dia grátis" : `sobram só ${sobram} dias grátis`}. O teste acaba <b>{curto(fim)}</b>, 7 dias depois do cadastro.</>}
          </p>
        )}
      </div>
    </Casca>
  );
}
