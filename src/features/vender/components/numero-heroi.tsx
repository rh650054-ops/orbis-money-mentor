/* The one big number of the Vender tab. Shrinks when the value is long, so it never
   breaks the line on a 360 px phone. */
import { useNumeroAnimado } from "@/shared/hooks/use-numero-animado";
import { reais } from "../lib/textos";

export function NumeroHeroi({ valor, cor }: { valor: number | null; cor: string }) {
  const animado = useNumeroAnimado(valor ?? 0);
  const texto = valor === null ? "R$ ?" : reais(Math.round(animado * 100) / 100);
  const final = valor === null ? texto : reais(valor);
  return (
    <p className={`font-black tabular-nums leading-[1.1] tracking-[-.03em] whitespace-nowrap ${final.length > 9 ? "text-[34px]" : "text-[48px]"}`}
      style={{ color: cor }}>{texto}</p>
  );
}
