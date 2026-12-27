/* Drives the race: one state per frame, one note per person passed. */
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/shared/motion";
import { lugarEm } from "./movimento";
import { acordeFinal, notaDaPassagem } from "./som";

export function useCorrida(antes: number, depois: number): { o: number; fim: boolean } {
  const parado = useReducedMotion();
  const [q, setQ] = useState({ o: antes, fim: false });
  const visto = useRef({ lugar: antes, quando: 0 });
  useEffect(() => {
    if (parado || antes === depois) { setQ({ o: depois, fim: true }); return; }
    const n = Math.abs(antes - depois);
    const desce = depois > antes;
    visto.current = { lugar: antes, quando: 0 };
    let id = 0;
    let inicio = 0;
    const quadro = (agora: number) => {
      if (!inicio) inicio = agora + 500;
      const r = lugarEm(agora - inicio, antes, depois);
      const lugar = Math.round(r.o);
      if (lugar !== visto.current.lugar) {
        visto.current.lugar = lugar;
        const ultimas = Math.abs(depois - lugar) < 3;
        // through the far places the phone cannot play a note for each one
        if (ultimas || agora - visto.current.quando > 60) { visto.current.quando = agora; notaDaPassagem(Math.abs(lugar - antes) / n, desce, ultimas); }
      }
      setQ(r);
      if (r.fim) acordeFinal(desce); else id = requestAnimationFrame(quadro);
    };
    id = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(id);
  }, [antes, depois, parado]);
  return q;
}
