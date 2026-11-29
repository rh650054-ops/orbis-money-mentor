/* E8 (Rick, 29/11/2026): ONE "Para resolver" card for everything that waits for the seller: bank
   expenses to classify and sales not received yet. Each part is a line that opens its list (three
   at a time, the most relevant first); the rest can wait. Shown only when something waits; once
   shown it stays for the visit, so a last answer can still be undone. */
import { useRef, useState } from "react";
import type { CaloteDia, Baixa } from "../api/calotes-schema";
import type { Decisao, Pendencia } from "../api/despesas-pendencias-schema";
import { CalotesPendentes } from "./calotes-pendentes";
import { DespesasPendentes } from "./despesas-pendentes";
import { Cartao, COR, reais } from "./pecas";

type Parte = "gastos" | "receber";

function Cabeca({ titulo, sub, aberto, onClick }: { titulo: string; sub: string; aberto: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={aberto}
      className="w-full min-h-11 flex items-center justify-between gap-3 py-3 text-left" style={{ borderTop: `1px solid ${COR.linha}` }}>
      <span className="min-w-0">
        <span className="block text-[14px] font-bold" style={{ color: COR.texto }}>{titulo}</span>
        <span className="block text-[12px] mt-0.5" style={{ color: COR.mute }}>{sub}</span>
      </span>
      <span className="text-[13px] font-extrabold shrink-0" style={{ color: COR.ouro }}>{aberto ? "Fechar ▴" : "Abrir ▾"}</span>
    </button>
  );
}

export function ParaResolver({ gastos, receber, ocupado = false, onDecidir, onDesfazerGasto, onBaixar, onDesfazerBaixa }: {
  gastos: Pendencia[]; receber: CaloteDia[]; ocupado?: boolean;
  onDecidir: (p: Pendencia, d: Decisao) => Promise<unknown>; onDesfazerGasto: (p: Pendencia, d: Decisao) => Promise<unknown>;
  onBaixar: (d: CaloteDia, t: Baixa, valor: number) => Promise<string>; onDesfazerBaixa: (id: string) => Promise<unknown>;
}) {
  const [aberto, setAberto] = useState<Parte | null>(gastos.length ? "gastos" : receber.length ? "receber" : null);
  const mostrou = useRef(false);
  if (gastos.length || receber.length) mostrou.current = true;
  if (!mostrou.current) return null;
  const alternar = (p: Parte) => setAberto((a) => (a === p ? null : p));
  const somaG = gastos.reduce((s, p) => s + p.valor, 0);
  const somaR = receber.reduce((s, d) => s + d.pendente, 0);
  return (
    <Cartao rotulo="Para resolver" tom={gastos.length || receber.length ? "ouro" : "normal"}>
      <p className="text-[11.5px] font-black uppercase tracking-[.14em]" style={{ color: COR.ouro }}>Para resolver</p>
      <p className="text-[12.5px] mt-1.5" style={{ color: COR.mute }}>Responda quando puder. O que ficar pendente mantém o lucro como estimado.</p>
      <div className="mt-2">
        {/* a part with nothing waiting is not shown (only while answering, to keep "Desfazer") */}
        {(gastos.length > 0 || aberto === "gastos") && (<>
          <Cabeca titulo="Gastos para conferir" aberto={aberto === "gastos"} onClick={() => alternar("gastos")}
            sub={gastos.length ? `${gastos.length} que o banco não deixou claro · ${reais(somaG)}` : "tudo conferido"} />
          {aberto === "gastos" && <DespesasPendentes embutido pendencias={gastos} ocupado={ocupado} onDecidir={onDecidir} onDesfazer={onDesfazerGasto} />}
        </>)}
        {(receber.length > 0 || aberto === "receber") && (<>
          <Cabeca titulo="A receber" aberto={aberto === "receber"} onClick={() => alternar("receber")}
            sub={receber.length ? `${receber.length} ${receber.length === 1 ? "dia" : "dias"} com venda que não caiu · ${reais(somaR)}` : "tudo resolvido"} />
          {aberto === "receber" && <CalotesPendentes embutido dias={receber} ocupado={ocupado} onBaixar={onBaixar} onDesfazer={onDesfazerBaixa} />}
        </>)}
      </div>
    </Cartao>
  );
}
