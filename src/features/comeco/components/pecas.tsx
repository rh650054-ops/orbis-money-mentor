/* Small pieces the screens of the new start share. */
import { useState, type ReactNode } from "react";
import { Check, Minus, Plus } from "lucide-react";

export const COR = { ouro: "#F5B800", ok: "#3DD68C", ruim: "#E5737F", sub: "#B9B3A6", mudo: "#8F897C" } as const;
const LIGADO = { background: "linear-gradient(180deg,#FFC63A,#F5B800)", color: "#1A1200", boxShadow: "0 4px 0 #B88700" };
const DESLIGADO = { background: "#101010", border: "1px solid rgba(255,255,255,.12)", color: COR.sub };

export function Rotulo({ children, cor = COR.mudo }: { children: ReactNode; cor?: string }) {
  return <p className="text-[11px] font-extrabold uppercase tracking-[.14em]" style={{ color: cor }}>{children}</p>;
}

/** Choice chips in a row. */
export function Fichas<T extends string | number>({ nome, opcoes, valor, onEscolher }: { nome: string; opcoes: readonly { id: T; texto: string }[]; valor: T | null; onEscolher: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={nome}>
      {opcoes.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === valor} onClick={() => onEscolher(o.id)}
          className="orbis-press flex-1 min-w-[64px] h-12 px-2 rounded-[14px] text-[15px] font-extrabold whitespace-nowrap" style={o.id === valor ? LIGADO : DESLIGADO}>{o.texto}</button>
      ))}
    </div>
  );
}

interface PassadorProps { nome: string; valor: number; mostrar: (n: number) => string; onMudar: (n: number) => void; passo?: number; min?: number; max?: number; digitar?: boolean; compacto?: boolean; cor?: string }

/** − value +. With `digitar`, a tap on the value opens the number keyboard. */
export function Passador({ nome, valor, mostrar, onMudar, passo = 1, min = 0, max = 1_000_000, digitar = false, compacto = false, cor }: PassadorProps) {
  const [digitando, setDigitando] = useState(false);
  const por = (n: number) => onMudar(Math.min(max, Math.max(min, n)));
  const botao = `orbis-press flex-none flex items-center justify-center rounded-[14px] ${compacto ? "w-11 h-11" : "w-[58px] h-[54px]"}`;
  const texto = `orbis-num w-full font-black ${compacto ? "text-[17px]" : "text-[26px]"}`;
  const fechar = (cru: string) => {
    const n = parseInt(cru.replace(/\D/g, ""), 10);
    if (Number.isFinite(n)) por(n);
    setDigitando(false);
  };
  return (
    <div className="flex items-center gap-2" role="group" aria-label={nome}>
      <button type="button" aria-label={`menos ${nome}`} onClick={() => por(valor - passo)} className={botao} style={DESLIGADO}><Minus size={20} /></button>
      <div className="flex-1 min-w-0 text-center">
        {digitando
          ? <input autoFocus type="text" inputMode="numeric" aria-label={nome} defaultValue={String(valor)} className={`${texto} bg-transparent text-center outline-none`}
              onFocus={(e) => e.target.select()} onBlur={(e) => fechar(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
          : <button type="button" disabled={!digitar} onClick={() => setDigitando(true)} className={texto} style={{ color: cor ?? "#F4F1EA" }}>{mostrar(valor)}</button>}
      </div>
      <button type="button" aria-label={`mais ${nome}`} onClick={() => por(valor + passo)} className={botao} style={DESLIGADO}><Plus size={20} /></button>
    </div>
  );
}

/** A big option: what it is and what happens. */
export function Opcao({ titulo, texto, onClick, disabled }: { titulo: string; texto: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="orbis-press w-full rounded-[18px] px-5 py-4 text-left disabled:opacity-50" style={{ background: "#101010", border: "1px solid rgba(245,184,0,.35)" }}>
      <span className="block text-[19px] font-black">{titulo}</span>
      <span className="block text-[14px] mt-0.5" style={{ color: COR.sub }}>{texto}</span>
    </button>
  );
}

export function Caixa({ children, ouro }: { children: ReactNode; ouro?: boolean }) {
  return <div className="rounded-[18px] px-4 py-3.5 text-left" style={{ background: "#101010", border: `1px solid ${ouro ? "rgba(245,184,0,.45)" : "rgba(255,255,255,.10)"}` }}>{children}</div>;
}

export function Linha({ nome, valor, cor }: { nome: string; valor: string; cor?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-[14px]" style={{ color: COR.sub }}>{nome}</span>
      <strong className="orbis-num text-[17px] font-extrabold text-right" style={{ color: cor ?? "#F4F1EA" }}>{valor}</strong>
    </div>
  );
}

export interface ItemDoDia { id: string; titulo: string; texto: string; feito?: boolean; rota?: string }

/** One line of the to-do list; with `onIr` it opens the function. */
export function Tarefa({ item, onIr }: { item: ItemDoDia; onIr?: (item: ItemDoDia) => void }) {
  const miolo = (
    <>
      <span className="flex-none w-6 h-6 rounded-full flex items-center justify-center" style={item.feito ? { background: COR.ok, color: "#0B1D14" } : { border: "2px solid #3A3833" }}>{item.feito && <Check size={14} strokeWidth={3.5} aria-label="feito" />}</span>
      <span className="flex-1 min-w-0"><b className="block text-[15px] font-extrabold leading-tight">{item.titulo}</b><span className="block text-[13px] mt-0.5" style={{ color: COR.sub }}>{item.texto}</span></span>
    </>
  );
  const classe = "w-full flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left";
  const fundo = { background: "#101010", border: "1px solid rgba(255,255,255,.08)" };
  return onIr && item.rota
    ? <button type="button" className={`orbis-press ${classe}`} style={fundo} onClick={() => onIr(item)}>{miolo}<span aria-hidden style={{ color: COR.ouro }}>›</span></button>
    : <div className={classe} style={fundo}>{miolo}</div>;
}
