/* Resumo · Saldo disponível, premium hero (04/12). Same definition as before (lib/saldo.ts,
   Consolidado): only money with a recent read is the big number; partial, stale, unavailable and
   negative states use the same pieces as the Bancos card. Trabalho / Pessoal pills open the Bancos tab. */
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { HomeFinancas } from "@/components/financas/FinancasHome";
import { COR, reais } from "@/features/financas-resumo";
import { dinheiro } from "../lib/ocultar";
import type { Consolidado, Parte } from "../lib/saldo";
import { CabecaDoSaldo, LinhasDoSaldo, NumeroDoSaldo } from "./linhas-do-saldo";

type Papel = "trabalho" | "pessoal" | "sem";
const ROTULO: Record<Papel, string> = { trabalho: "Trabalho", pessoal: "Pessoal", sem: "Sem classificação" };
const COR_PAPEL: Record<Papel, string> = { trabalho: COR.ouro, pessoal: COR.azul, sem: "#8f897f" };

/** The gold "eclipse" behind the balance (Rick, 04/12): a dark disc whose rim is lit in gold, plus a
 *  soft halo. Pure CSS, decorative only, behind the content (-z-10), never captures touches. */
/** The opening plays once per app session: switching tabs back to the Resumo does not replay it. */
let jaAbriu = false;
function useAbertura() {
  const [anima] = useState(() => !jaAbriu);
  useEffect(() => { jaAbriu = true; }, []);
  return anima;
}
const sobe = (anima: boolean, atraso: number) =>
  anima ? { className: "vant-saldo-sobe", style: { animationDelay: `${atraso}ms` } } : {};

function Eclipse({ anima }: { anima: boolean }) {
  // two masks, intersected: fades away from the top-right corner AND fades in from the top edge,
  // so no straight cut shows where the section starts
  const fade = "radial-gradient(75% 90% at 80% 25%, #000 35%, transparent 78%), linear-gradient(to bottom, transparent 0%, #000 22%)";
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 -z-10 ${anima ? "vant-eclipse-nasce" : ""}`}
      style={{ maskImage: fade, WebkitMaskImage: fade, maskComposite: "intersect", WebkitMaskComposite: "source-in" }}>
      <div className="absolute inset-0" style={{ background: "radial-gradient(70% 70% at 80% 10%, rgba(245,184,0,.08) 0%, rgba(245,184,0,0) 70%)" }} />
      <div className={`absolute rounded-full ${anima ? "vant-eclipse-acende" : ""}`} style={{
        width: 460, height: 460, right: "calc(30% - 460px)", top: -320, background: "#0a0a09",
        boxShadow: "inset 6px -6px 8px -6px rgba(255,226,140,.85), inset 18px -16px 34px -20px rgba(245,184,0,.45), -10px 10px 36px -14px rgba(245,184,0,.35), -40px 34px 90px -36px rgba(245,184,0,.2)",
      }} />
    </div>
  );
}

function Pilula({ papel, parte, oculto, onClick }: { papel: Papel; parte: Parte; oculto: boolean; onClick: () => void }) {
  const v = parte.recente;
  return (
    <button type="button" onClick={onClick} aria-label={`${ROTULO[papel]}: ver contas`}
      className="min-w-0 flex-1 basis-[130px] rounded-[16px] px-3 py-2 flex flex-col items-center active:scale-[0.98] transition"
      style={{ background: "#151513", border: `1px solid ${COR.borda}` }}>
      <span className="flex items-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap" style={{ color: COR.sub }}>
        <span aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ background: COR_PAPEL[papel] }} />{ROTULO[papel]}
      </span>
      <span className="text-[15px] max-[359px]:text-[13.5px] font-black tabular-nums whitespace-nowrap mt-0.5"
        style={{ color: v == null ? COR.mute : v < 0 && !oculto ? COR.vermelho : COR.texto }}>
        {v == null ? (parte.semConfirmacao != null ? "sem leitura" : "—") : dinheiro(v, oculto)}
      </span>
    </button>
  );
}

export function SaldoHero({ h, c, oculto, onOcultar, onVerBancos }: {
  h: HomeFinancas; c: Consolidado; oculto: boolean; onOcultar: () => void; onVerBancos: () => void;
}) {
  const anima = useAbertura();
  const negativo = c.conferido && (c.recente ?? 0) < 0;
  // a long amount gets a smaller font: never cut digits of the balance
  const texto = c.recente == null ? "" : dinheiro(c.recente, oculto);
  const tamanho = texto.length > 14 ? 28 : texto.length > 11 ? 34 : 40;
  const papeis = (["trabalho", "pessoal", "sem"] as const).filter((k) => c.partes[k].contas > 0);
  return (
    <section aria-label="Saldo disponível" className="relative isolate flex flex-col items-center text-center pt-5 pb-1 -mx-1 px-1 rounded-[24px] overflow-hidden">
      <Eclipse anima={anima} />
      <div {...sobe(anima, 150)}><CabecaDoSaldo c={c}>
        <span className="text-[13px] font-semibold" style={{ color: negativo ? COR.vermelho : COR.sub }}>
          {negativo ? "Você está no negativo" : "Saldo disponível"}
        </span>
        <button type="button" onClick={onOcultar} aria-pressed={oculto} aria-label={oculto ? "Mostrar valores" : "Ocultar valores"}
          className="w-9 h-9 -my-2 rounded-full flex items-center justify-center active:scale-90 transition" style={{ color: COR.sub }}>
          {oculto ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
        </button>
      </CabecaDoSaldo></div>
      {/* keyed by "conferido" so the number rises when it arrives, not under the loading bar */}
      <div key={c.conferido ? "ok" : "lendo"} {...sobe(anima, 260)}><NumeroDoSaldo c={c} oculto={oculto} tamanho={tamanho} /></div>
      <div {...sobe(anima, 380)}><div className="[&_p]:justify-center mt-1"><LinhasDoSaldo c={c} oculto={oculto} /></div></div>
      {c.conferido && papeis.length > 0 && (
        <div className={`flex flex-wrap justify-center gap-2 mt-4 w-full max-w-[420px] ${anima ? "vant-saldo-sobe" : ""}`} style={anima ? { animationDelay: "480ms" } : undefined}>
          {papeis.map((k) => <Pilula key={k} papel={k} parte={c.partes[k]} oculto={oculto} onClick={onVerBancos} />)}
        </div>
      )}
      {c.conferido && papeis.length === 0 && (
        <button type="button" onClick={onVerBancos} className="mt-3 min-h-11 text-[13px] font-extrabold" style={{ color: COR.ouro }}>Ver minhas contas →</button>
      )}
      {negativo && h.causas && h.causas.length > 0 && (
        <div className="w-full rounded-xl px-3 py-1 mt-4 text-left" style={{ background: "rgba(255,107,94,.06)", border: "1px solid rgba(255,107,94,.25)" }}>
          <p className="text-[10px] font-black tracking-[.14em] pt-2" style={{ color: COR.mute }}>O QUE MAIS SAIU NESSES 7 DIAS</p>
          {h.causas.slice(0, 3).map((x, i) => (
            <div key={i} className="flex items-center gap-2 py-2" style={{ borderTop: i === 0 ? "none" : `1px solid ${COR.linha}` }}>
              <span className="flex-1 min-w-0 text-[13px] font-extrabold truncate">{x.descricao}</span>
              <span className="text-[13px] font-black tabular-nums" style={{ color: COR.vermelho }}>{oculto ? "R$ •••••" : `− ${reais(x.valor)}`}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
