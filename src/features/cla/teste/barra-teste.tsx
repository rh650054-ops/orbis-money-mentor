/* TEST BUILD ONLY: the way into the test, and the gold bar that stays on every clan screen while it is on. */
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, SlidersHorizontal } from "lucide-react";
import type { Brasao } from "../types";
import { ControleTeste } from "./controle-teste";
import { diaDaSemana } from "./mundo";
import { comecarTeste, mundo, testeLigado, useTeste } from "./simulador";

const NOME = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
/** Every change of the test world refreshes what is on screen. Used by `Tela` and by the Foco strip. */
export function useAtualizar() {
  const qc = useQueryClient(), v = useTeste(), antes = useRef(v);
  useEffect(() => { if (antes.current !== v) { antes.current = v; void qc.invalidateQueries({ queryKey: ["cla"] }); } }, [v, qc]);
}

export function BarraTeste() {
  useAtualizar();
  const [aberto, setAberto] = useState(false);
  const m = mundo();
  if (!testeLigado() || !m) return null;
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="cla-so-teste sticky z-30 w-full min-h-11 mb-1 rounded-[13px] px-3 flex items-center gap-2 text-[13px] font-extrabold" style={{ top: "env(safe-area-inset-top)", background: "#F5B800", color: "#1a1305" }}>
        <FlaskConical className="w-[18px] h-[18px]" /><span className="flex-1 text-left">Teste · {NOME[diaDaSemana(m.hoje) - 1]}, dia {Number(m.hoje.slice(8))}</span>Controle<SlidersHorizontal className="w-[18px] h-[18px]" />
      </button>
      <ControleTeste aberto={aberto} onFechar={() => setAberto(false)} />
    </>
  );
}

/** Only for who the server lets create a clan (today, only Rick). */
export function EntrarNoTeste({ liberado, base }: { liberado: boolean; base?: { nome: string; brasao: Brasao } }) {
  if (!liberado || testeLigado()) return null;
  return (
    <button type="button" onClick={() => { comecarTeste(base ? { nome: base.nome, brasao: base.brasao } : null, true); window.scrollTo(0, 0); }} className="rounded-[20px] border border-dashed p-3.5 text-left flex items-center gap-3 active:scale-[.98] transition-transform" style={{ borderColor: "rgba(245,184,0,.6)", background: "#141005" }}>
      <FlaskConical className="w-6 h-6 shrink-0" style={{ color: "#F5B800" }} />
      <span className="flex-1"><b className="block text-[15px] font-extrabold">Testar com time de mentira</b><span className="block text-[13px]" style={{ color: "#b3ab9c" }}>Você controla os dias, as vendas e a guerra. Nada vai pra sua conta.</span></span>
    </button>
  );
}
