/* Small pieces of the clan screens, in the look of the X1 arena (black, gold, green, red). */
import type { CSSProperties, ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import "@/components/x1/x1.css";
import { BarraTeste } from "../teste/barra-teste";

export const OURO = "#F5B800", OK = "#3DD68C", CORAL = "#ff7d8c", APAGADO = "#8f887c", SUAVE = "#b3ab9c", CLARO = "#e9e4d8";
export const reais = (v: number) => `R$ ${Math.round(v).toLocaleString("pt-BR")}`;

const FUNDO: Record<string, CSSProperties> = {
  liso: { background: "#0e0e10", borderColor: "#22201a" },
  ouro: { background: "linear-gradient(160deg,#1f1604,#0e0e10 70%)", borderColor: "rgba(245,184,0,.45)" },
  verde: { background: "linear-gradient(160deg,#0b2016,#0e0e10 70%)", borderColor: "rgba(61,214,140,.45)" },
  coral: { background: "linear-gradient(160deg,#2a0c11,#0e0e10 70%)", borderColor: "rgba(242,70,90,.4)" },
};
export function Cartao({ tom = "liso", className = "", style, children }: { tom?: keyof typeof FUNDO; className?: string; style?: CSSProperties; children: ReactNode }) {
  return <section className={`rounded-[20px] border p-3.5 ${className}`} style={{ ...FUNDO[tom], ...style }}>{children}</section>;
}

export function Rotulo({ cor = APAGADO, className = "", children }: { cor?: string; className?: string; children: ReactNode }) {
  return <span className={`block text-[11px] font-black tracking-[.13em] uppercase ${className}`} style={{ color: cor }}>{children}</span>;
}

export function Etiqueta({ cor, children }: { cor?: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap"
      style={cor ? { color: cor, borderColor: `${cor}55`, background: `${cor}18` } : { color: CLARO, borderColor: "#2a2823", background: "#16151a" }}>{children}</span>
  );
}

export function Barra({ pct, cor = "linear-gradient(90deg,#B88700,#FFC63A)", altura = 9 }: { pct: number; cor?: string; altura?: number }) {
  return (
    <span className="block w-full rounded-full overflow-hidden" style={{ height: altura, background: "#1c1b20" }}>
      <i className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: cor }} />
    </span>
  );
}

/** `teclado` = height of the open phone keyboard: the footer then sits right above it. */
export function Tela({ titulo, voltar, direita, children, rodape, teclado = 0 }: { titulo: string; voltar: string; direita?: ReactNode; children: ReactNode; rodape?: ReactNode; teclado?: number }) {
  const navigate = useNavigate();
  return (
    <div className={`max-w-lg mx-auto text-white ${rodape ? "pb-28" : "pb-6"}`}>
      <BarraTeste />
      <header className="flex items-center gap-1 min-h-11">
        <button type="button" onClick={() => navigate(voltar)} aria-label="Voltar" className="w-11 h-11 -ml-3 grid place-items-center" style={{ color: SUAVE }}><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="flex-1 text-[12px] font-black tracking-[.13em] uppercase" style={{ color: SUAVE }}>{titulo}</h1>
        {direita}
      </header>
      <div className="flex flex-col gap-3">{children}</div>
      {rodape && (
        <div className="fixed inset-x-0 z-40 px-4 pt-6 pointer-events-none" style={{ bottom: teclado ? teclado + 8 : "calc(env(safe-area-inset-bottom) + 80px)", background: "linear-gradient(transparent,#000 60%)" }}>
          <div className="max-w-lg mx-auto pointer-events-auto">{rodape}</div>
        </div>
      )}
    </div>
  );
}

export function Carregando() {
  return <div className="max-w-lg mx-auto flex flex-col gap-3" role="status" aria-label="Carregando">{[56, 168, 220].map((h) => <div key={h} className="rounded-[20px] animate-pulse" style={{ height: h, background: "#141416" }} />)}</div>;
}

export function Falhou({ onTentar }: { onTentar: () => void }) {
  return (
    <Cartao className="text-center max-w-lg mx-auto">
      <p className="text-[15px] font-extrabold text-white">Não deu pra abrir o clã agora</p>
      <p className="text-[13px] mt-1 mb-3" style={{ color: SUAVE }}>Confira a internet e tente de novo.</p>
      <button type="button" className="x1-btn fantasma" onClick={onTentar}>Tentar de novo</button>
    </Cartao>
  );
}
