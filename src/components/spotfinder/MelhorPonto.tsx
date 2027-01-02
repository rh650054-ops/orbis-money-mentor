import { formatCurrency } from "@/shared/lib/utils";
import { nomeDoSinal } from "@/components/defcon/DefconSinalSheet";
import { DIAS_SEM, GOLD, OK, TXT2, type Meu } from "./caca-lib";

/** The seller's own best spot, from their DEFCON history. `hoje` = best spot on this weekday, when it is another one. */
export function MelhorPonto({ m, hoje, dia }: { m: Meu; hoje: Meu | null; dia: number }) {
  if (m.rs_hora == null) return null;
  return (
    <div className="rounded-[22px] p-4" style={{ background: "linear-gradient(165deg,#1a1305,#111111 60%)", border: `1px solid ${GOLD}44` }}>
      <p className="text-[12px] font-black tracking-[.08em]" style={{ color: GOLD }}>SEU MELHOR PONTO · DO SEU DEFCON</p>
      <div className="flex items-start justify-between gap-4 mt-1.5">
        <p className="text-[17px] font-extrabold leading-snug text-foreground">{nomeDoSinal({ vias: m.vias, osm_id: m.osm_id })}</p>
        <p className="orbis-num text-[20px] font-black leading-snug shrink-0" style={{ color: OK }}>{formatCurrency(m.rs_hora).replace(/,00$/, "")}<span className="text-[13px] font-bold">/h</span></p>
      </div>
      <p className="text-[13px] leading-relaxed mt-1" style={{ color: TXT2 }}>
        {m.dias} dia{m.dias === 1 ? "" : "s"} lá.
        {m.melhor_dia_semana != null && m.melhor_hora != null && <> Seu melhor horário é {DIAS_SEM[m.melhor_dia_semana]} às {m.melhor_hora}h.</>}
        {hoje && hoje.osm_id !== m.osm_id && <> Hoje ({DIAS_SEM[dia]}) seu melhor histórico é em <b className="text-foreground">{nomeDoSinal({ vias: hoje.vias, osm_id: hoje.osm_id })}</b>.</>}
      </p>
    </div>
  );
}
