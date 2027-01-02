import { Navigation } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { nomeDoSinal } from "@/components/defcon/DefconSinalSheet";
import { DIAS_SEM, HOT, OK, TXT2, km, picos, rota, type Sinal } from "./caca-lib";

/** The one answer of the screen: where to go at this hour. */
export function SinalDeAgora({ s, dia, h }: { s: Sinal; dia: number; h: number }) {
  const pico = picos(s.horas);
  return (
    <div className="rounded-[22px] p-4" style={{ background: "linear-gradient(165deg,#241104 0%,#111111 58%)", border: `1px solid ${HOT}55` }}>
      <p className="text-[12px] font-black tracking-[.08em]" style={{ color: "#ff9d4d" }}>O SINAL DE AGORA · {DIAS_SEM[dia]!.toUpperCase()}, {h}H</p>
      <div className="flex items-start justify-between gap-4 mt-2">
        <p className="text-[21px] font-black text-foreground leading-tight">{nomeDoSinal(s)}</p>
        {s.rs_hora != null && <p className="orbis-num text-[26px] font-black leading-none shrink-0 pt-0.5" style={{ color: OK }}>{formatCurrency(s.rs_hora).replace(",00", "")}<span className="text-[15px] font-bold">/h</span></p>}
      </div>
      <p className="text-[14px] mt-2 leading-relaxed" style={{ color: TXT2 }}>
        <b className="text-foreground">{km(s.distancia_km)}</b> · {s.vendedores} vendedores{pico && <><br />Melhores horas: <b className="text-foreground">{pico}</b></>}
      </p>
      <a href={`${rota(s)}&travelmode=transit`} target="_blank" rel="noreferrer" className="orbis-cta w-full mt-4" style={{ height: 52, fontSize: 15 }}>
        <Navigation className="w-4 h-4" strokeWidth={2.6} /> IR PRA ESSE SINAL
      </a>
    </div>
  );
}
