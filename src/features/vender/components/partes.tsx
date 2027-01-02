/* The parts of a day: the stacked bar and one line per part, in the same colors everywhere.
   Green = entered the bank, sand = cash, dashed = not confirmed yet. */
import type { ReactNode } from "react";
import { COR } from "@/shared/components/vant-ui";

export const COR_PARTE = { banco: COR.ok, dinheiro: "#C9B98F", aberto: COR.ouro, falta: COR.coral, mudo: "#6b665d" } as const;
export interface Parte { valor: number; cor: string; tracejada?: boolean }

export function BarraPartes({ partes, altura = 14 }: { partes: Parte[]; altura?: number }) {
  return (
    <div aria-hidden className="flex gap-[3px] w-full" style={{ height: altura }}>
      {partes.filter((p) => p.valor > 0).map((p) => (
        <span key={`${p.cor}${p.tracejada ? "t" : ""}`} className="h-full rounded-[5px] min-w-[10px] transition-[flex-grow] duration-500 ease-out"
          style={{ flex: `${p.valor} 1 0%`, background: p.tracejada ? "#1b1a1c" : p.cor, border: p.tracejada ? `1.5px dashed ${p.cor}` : undefined }} />
      ))}
    </div>
  );
}

export function Ponto({ cor, tracejada }: { cor: string; tracejada?: boolean }) {
  return <span aria-hidden className="w-[11px] h-[11px] rounded-[4px] shrink-0" style={tracejada ? { border: `1.5px dashed ${cor}` } : { background: cor }} />;
}

export function LinhaParte({ cor, tracejada, nome, apoio, valor, corValor = COR.texto }: {
  cor: string; tracejada?: boolean; nome: string; apoio?: string; valor: ReactNode; corValor?: string;
}) {
  return (
    <div className="flex items-center gap-2.5 py-[7px]">
      <Ponto cor={cor} tracejada={tracejada} />
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-semibold leading-snug" style={{ color: COR.suave }}>{nome}</span>
        {apoio && <span className="block text-[12px] leading-snug" style={{ color: COR.apagado }}>{apoio}</span>}
      </span>
      <span className="text-[15.5px] font-black tabular-nums whitespace-nowrap" style={{ color: corValor }}>{valor}</span>
    </div>
  );
}

export function LinhaTotal({ nome, valor }: { nome: string; valor: string }) {
  return (
    <div className="flex items-center justify-between gap-2.5 mt-1.5 pt-3 pl-[21px]" style={{ borderTop: "1px solid #2a2823" }}>
      <span className="text-[14px] font-extrabold">{nome}</span>
      <span className="text-[17px] font-black tabular-nums whitespace-nowrap">{valor}</span>
    </div>
  );
}
