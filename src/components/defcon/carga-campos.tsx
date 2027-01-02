/* Carga do dia — the fields shared by the product card and the same-price group card (moved out of
   DefconCargaDoDia on 02/01/2027, unchanged). */
import { useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { arrumarDinheiro, limparDinheiro, reaisDeTexto, textoDeReais } from "@/shared/lib/dinheiro";

/* ---------- campo de preço: regra do app (12/10) — digitou "5" = R$ 5,00, a vírgula é dele ---------- */
/** "Batida" -> "Batidas", "Água" -> "Águas", "Pão" -> "Pães" nao: fica "Pães" fora
 *  do alcance. Regra simples de portugues que cobre quase todo produto de rua;
 *  quando erra, erra num plural feio, nunca num numero errado. */
export function plural(nome: string) {
  const n = (nome || "").trim();
  if (!n) return n;
  const f = n.slice(-1).toLowerCase();
  if (n.toLowerCase().endsWith("ao")) return n.slice(0, -2) + "oes";
  if (n.toLowerCase().endsWith("\u00e3o")) return n.slice(0, -2) + "\u00f5es";
  if ("aeiou\u00e1\u00e9\u00ed\u00f3\u00fa\u00e2\u00ea\u00f4\u00e3\u00f5".includes(f)) return n + "s";
  if (f === "m") return n.slice(0, -1) + "ns";
  if (f === "r" || f === "z") return n + "es";
  if (f === "l") return n.slice(0, -1) + "is";
  if (f === "s") return n;
  return n + "s";
}

export function PrecoBox({ rotulo, valor, destaque, onCommit, onRemover, autoFocus }: {
  rotulo: string; valor: number; destaque?: boolean; onCommit: (n: number) => void; onRemover?: () => void; autoFocus?: boolean;
}) {
  const [texto, setTexto] = useState(valor > 0 ? textoDeReais(valor) : "");
  const [foco, setFoco] = useState(false);
  if (!foco && valor > 0 && texto !== textoDeReais(valor)) setTexto(textoDeReais(valor));
  const num = () => reaisDeTexto(texto);
  return (
    <div className="flex-1 min-w-0 rounded-[13px] border px-2.5 pt-2 pb-2 relative"
      style={{ borderColor: destaque ? "rgba(245,184,0,.32)" : "rgba(255,255,255,.10)", background: destaque ? "rgba(245,184,0,.06)" : "rgba(0,0,0,.35)" }}>
      <div className="flex items-center justify-between">
        <span className="text-[9.5px] font-bold uppercase tracking-[.1em]" style={{ color: destaque ? "var(--orbis-gold)" : "var(--orbis-fg-3)" }}>{rotulo}</span>
        {onRemover && (
          <button type="button" onClick={onRemover} aria-label="Tirar esse preço" className="-mr-1 -mt-1 p-1" style={{ color: "var(--orbis-fg-3)" }}><X className="w-3 h-3" /></button>
        )}
      </div>
      <div className="flex items-baseline gap-1 mt-0.5">
        <span className="text-[11px] font-semibold" style={{ color: "var(--orbis-fg-3)" }}>R$</span>
        <input
          type="text" inputMode="decimal" value={texto} placeholder="0" autoFocus={autoFocus}
          onFocus={() => setFoco(true)}
          onChange={(e) => setTexto(limparDinheiro(e.target.value))}
          onBlur={() => { setFoco(false); setTexto(arrumarDinheiro(texto)); onCommit(num()); }}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className="w-full bg-transparent outline-none text-[17px] font-extrabold tabular-nums"
          aria-label={rotulo}
        />
      </div>
    </div>
  );
}

/* ---------- stepper de quantidade (persiste no blur / no toque) ---------- */
export function Stepper({ valor, onCommit }: { valor: number; onCommit: (q: number) => void }) {
  const [texto, setTexto] = useState(String(valor));
  const [foco, setFoco] = useState(false);
  if (!foco && texto !== String(valor)) setTexto(String(valor));
  const commit = (n: number) => { if (Number.isFinite(n) && n >= 1 && n !== valor) onCommit(n); else setTexto(String(valor)); };
  return (
    <div className="flex items-center h-[42px] rounded-[13px] border overflow-hidden shrink-0" style={{ borderColor: "rgba(255,255,255,.12)" }}>
      <button type="button" onClick={() => commit(valor - 1)} className="w-[38px] h-full flex items-center justify-center active:bg-white/10" aria-label="Menos" style={{ color: "var(--orbis-fg-2)" }}><Minus className="w-4 h-4" /></button>
      <input type="number" inputMode="numeric" min={1} value={texto}
        onChange={(e) => setTexto(e.target.value)} onFocus={() => setFoco(true)}
        onBlur={() => { setFoco(false); commit(parseInt(texto, 10)); }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        className="w-[46px] h-full bg-transparent text-center text-[17px] font-extrabold outline-none border-x tabular-nums" style={{ borderColor: "rgba(255,255,255,.10)" }} aria-label="Quantidade" />
      <button type="button" onClick={() => commit(valor + 1)} className="w-[38px] h-full flex items-center justify-center active:bg-white/10" aria-label="Mais" style={{ color: "var(--orbis-fg-2)" }}><Plus className="w-4 h-4" /></button>
    </div>
  );
}
