/* "Últimas que caíram": the last entries the bank showed on the day of the hero. */
import { Check, CreditCard } from "lucide-react";
import { horaBR } from "@/components/conectar/pluggy";
import { COR, Secao } from "@/shared/components/vant-ui";
import type { Entrada } from "../types";
import { reais } from "../lib/textos";

export function LinhaEntrada({ e }: { e: Pick<Entrada, "maq" | "nome" | "valor"> & { hora: string } }) {
  const cor = e.maq ? COR.info : COR.ok;
  const Icone = e.maq ? CreditCard : Check;
  return (
    <div className="flex items-center gap-3 py-[9px]">
      <span className="w-[34px] h-[34px] rounded-[11px] grid place-items-center shrink-0" style={{ background: `${cor}1f` }}><Icone className="w-[17px] h-[17px]" style={{ color: cor }} strokeWidth={2.6} /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-extrabold leading-snug truncate">{e.maq ? "Maquininha" : e.nome ? `Pix de ${e.nome}` : "Pix recebido"}</span>
        {e.hora && <span className="block text-[12px] leading-snug" style={{ color: COR.apagado }}>{e.hora}</span>}
      </span>
      <span className="text-[16px] font-black tabular-nums whitespace-nowrap" style={{ color: COR.ok }}>+ {reais(e.valor)}</span>
    </div>
  );
}

export function UltimasEntradas({ entradas }: { entradas: Entrada[] }) {
  if (entradas.length === 0) return null;
  return (
    <Secao titulo="ÚLTIMAS QUE CAÍRAM" id="sec-ultimas">
      <div className="flex flex-col divide-y divide-[#1b1a17] -my-[7px]">
        {entradas.map((e, i) => <LinhaEntrada key={`${e.quando ?? "s"}-${i}`} e={{ ...e, hora: horaBR(e.quando) }} />)}
      </div>
    </Secao>
  );
}
