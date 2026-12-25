/* The crest on screen. The markup is built only from fixed lists (lib/brasao.ts), never from typed text. */
import { memo, useId, useMemo } from "react";
import { desenharBrasao, desenharEmblema } from "../lib/brasao";
import type { Brasao as TBrasao } from "../types";

export const Brasao = memo(function Brasao({ brasao, tamanho, nome, nivel = 1, className = "" }: {
  brasao: TBrasao; tamanho: number; /** clan name for screen readers; without it the crest is decoration */ nome?: string; nivel?: number; className?: string;
}) {
  const id = "cla" + useId().replace(/\W/g, "");
  const { forma, simb, cor, campo } = brasao;
  const d = useMemo(() => desenharBrasao({ forma, simb, cor, campo }, id, nivel), [forma, simb, cor, campo, id, nivel]);
  return (
    <svg width={tamanho} height={Math.round(tamanho * d.proporcao)} viewBox={d.viewBox} className={`block shrink-0 ${className}`}
      {...(nome ? { role: "img", "aria-label": `Brasão do clã ${nome}` } : { "aria-hidden": true })}
      dangerouslySetInnerHTML={{ __html: d.miolo }} />
  );
});

export const Emblema = memo(function Emblema({ simb, tamanho }: { simb: string; tamanho: number }) {
  return <svg width={tamanho} height={tamanho} viewBox="-3 -3 70 72" aria-hidden className="block" dangerouslySetInnerHTML={{ __html: desenharEmblema(simb).miolo }} />;
});
