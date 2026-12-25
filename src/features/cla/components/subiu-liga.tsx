/* Same celebration as the seller ranking (LeagueTransition), with the clan crest on the badge. */
import { useEffect } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import { LIGAS } from "../lib/liga";
import type { Brasao as TBrasao } from "../types";
import { Brasao } from "./brasao";
import { reais } from "./pecas";

export function SubiuLiga({ nivel, brasao, total, mes, onFechar }: { nivel: number; brasao: TBrasao; total: number; mes: string; onFechar: () => void }) {
  const liga = LIGAS[nivel]!, prox = LIGAS[nivel + 1];
  useEffect(() => { void confetti({ particleCount: 120, spread: 100, origin: { y: 0.6 }, colors: [liga.cor, "#ffffff", "#F5D77A"], disableForReducedMotion: true }); }, [liga.cor]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`O clã subiu pra Liga ${liga.nome}`} className="fixed inset-0 z-[120] grid place-items-center bg-black/90 px-7 text-center text-white orbis-fade-in">
      <div className="max-w-sm w-full">
        <p className="text-[11px] tracking-[.36em]" style={{ color: liga.cor }}>PROMOÇÃO DE LIGA</p>
        <div className="relative w-[180px] mx-auto mt-4 orbis-league-pop"><img src={liga.icone} alt="" className="w-[180px] h-[180px] object-contain" /><span className="absolute inset-x-0 -bottom-5 grid place-items-center"><Brasao brasao={brasao} tamanho={70} /></span></div>
        <h2 className="text-[32px] font-black mt-9 uppercase" style={{ color: liga.cor }}>{liga.nome}</h2>
        <p className="text-[18px] font-extrabold">O clã subiu de liga!</p>
        <p className="text-[14px] mt-1.5 mb-5 text-[#b3ab9c]">{reais(total)} vendidos em {mes}.{prox ? ` A próxima é ${prox.nome}.` : ""}</p>
        <button type="button" autoFocus className="x1-btn ouro" onClick={onFechar}>BORA!</button>
      </div>
    </div>, document.body);
}
