/* Placar ao vivo do Foco: posição, foto, nome e quanto fez, líder em dourado, você destacado e
   "subindo" em quem ganhou posição. Tem altura limitada de propósito (25/12/2026): com 6 no X1 a
   lista empurrava Pausar e Encerrar pra fora da tela. Mostra 3 linhas (líder, quem está logo na sua
   frente e você) e "ver os N" abre todo mundo. Serve pra qualquer grupo, não só o X1. */
import { useState } from "react";
import { ChevronDown, Crown, TrendingUp } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { X1Avatar } from "@/components/x1/X1Avatar";
import { janelaDoPlacar, type PlacarPessoa } from "./placar-janela";

const GOLD = "#F5B800";
const OK = "#3DD68C";
const primeiro = (n: string) => (n || "").trim().split(/\s+/)[0] || "Vendedor";

export function PlacarAoVivo({ titulo, grupo, status, statusBom = false, aoTocar, rotuloToque, max = 3 }: {
  titulo: string;
  /** ranked, highest total first */
  grupo: PlacarPessoa[];
  status?: string;
  /** green (you lead) instead of red */
  statusBom?: boolean;
  aoTocar: () => void;
  rotuloToque: string;
  max?: number;
}) {
  const [todos, setTodos] = useState(false);
  const temMais = grupo.length > max;
  const linhas = todos ? grupo : janelaDoPlacar(grupo, max);

  return (
    <div className="relative mx-auto w-[min(340px,92vw)] rounded-[18px] border px-3 pt-2 pb-2 text-left"
      style={{ background: "radial-gradient(120% 90% at 50% 0%, #1a1306, #0b0b0d 70%)", borderColor: "rgba(245,184,0,.35)", boxShadow: "0 0 16px rgba(245,184,0,.14)" }}>
      {/* the whole card opens the arena; "ver os N" sits above this layer */}
      <button type="button" onClick={aoTocar} aria-label={rotuloToque} className="absolute inset-0 rounded-[18px] active:bg-white/5 transition-colors" />
      <div className="relative pointer-events-none">
        <div className="flex items-center justify-between gap-2 text-[9.5px] leading-[14px] font-black tracking-[.2em] whitespace-nowrap" style={{ color: "#8a8378" }}>
          <span className="flex items-center gap-1.5 min-w-0"><i className="w-1.5 h-1.5 shrink-0 rounded-full animate-pulse" style={{ background: "#F2465A" }} /> <span className="truncate">{titulo} · {grupo.length} NA BRIGA</span></span>
          <span className={`shrink-0 ml-auto ${temMais ? "max-[359px]:hidden" : ""}`}>HOJE</span>
          {temMais && (
            <button type="button" onClick={() => setTodos((v) => !v)} aria-expanded={todos}
              className="pointer-events-auto shrink-0 -my-3 -mr-3 py-3 pl-3 pr-3 inline-flex items-center gap-0.5 text-[11px] tracking-normal active:opacity-60" style={{ color: GOLD }}>
              {todos ? "ver menos" : `ver os ${grupo.length}`}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${todos ? "rotate-180" : ""}`} strokeWidth={2.6} />
            </button>
          )}
        </div>
        <ol className="mt-1.5 space-y-0.5">
          {linhas.map((g) => {
            const lidera = g.pos === 1 && g.total > 0;
            return (
              <li key={g.id} className="flex items-center gap-2 h-[30px] rounded-[10px] px-1.5 transition-colors"
                style={g.eu ? { background: "rgba(245,184,0,.1)", boxShadow: "inset 0 0 0 1px rgba(245,184,0,.45)" } : g.subindo ? { background: "rgba(61,214,140,.08)" } : undefined}>
                <span className="w-4 text-center text-[12px] font-black tabular-nums" style={{ color: lidera ? GOLD : "#8a8378" }}>{g.pos}</span>
                <span className="relative inline-flex">
                  <X1Avatar url={g.avatar} nome={g.nome} size={24} cor={lidera ? GOLD : g.eu ? GOLD : "#3a3833"} />
                  {lidera && <Crown className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3" style={{ color: GOLD }} fill={GOLD} strokeWidth={1} />}
                </span>
                <span className="flex-1 min-w-0 truncate text-[12.5px] font-black" style={{ color: g.eu ? "#fff" : "#e9e4d8" }}>{g.eu ? "Você" : primeiro(g.nome)}</span>
                {g.subindo && (
                  <span className="shrink-0 inline-flex items-center gap-0.5 text-[9.5px] font-black px-1.5 py-0.5 rounded-full" style={{ color: OK, background: "rgba(61,214,140,.14)" }}>
                    <TrendingUp className="w-3 h-3" /> subindo
                  </span>
                )}
                <span className="shrink-0 text-[12.5px] font-black tabular-nums" style={{ color: lidera ? GOLD : "#e9e4d8" }}>{formatCurrency(g.total)}</span>
              </li>
            );
          })}
        </ol>
        {status && <p className="mt-1 text-center text-[11px] leading-[16px] font-bold" style={{ color: statusBom ? OK : "#ff9aa6" }}>{status}</p>}
      </div>
    </div>
  );
}
