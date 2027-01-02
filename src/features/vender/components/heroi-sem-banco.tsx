/* Level 1, without a bank: what the seller sold (his own number) and the question only the bank
   answers. The same parts as the hero with a bank, so he sees what he is missing. */
import type { ReactNode } from "react";
import { Landmark, Loader2, Lock } from "lucide-react";
import { COR } from "@/shared/components/vant-ui";
import type { DiaConc } from "../types";
import { contaDoDia } from "../lib/conciliacao";
import { reais } from "../lib/textos";
import { BarraPartes, COR_PARTE, LinhaParte } from "./partes";
import { NumeroHeroi } from "./numero-heroi";

export interface Chamada { texto: string; nota: string; onClick: () => void; carregando?: boolean }

const Moldura = ({ children }: { children: ReactNode }) => (
  <section aria-label="Ligar o banco" className="rounded-[22px] p-[18px]" style={{ background: `linear-gradient(170deg,rgba(245,184,0,.24),${COR.card} 56%)`, border: "1px solid rgba(245,184,0,.5)" }}>{children}</section>
);

function Botao({ c }: { c: Chamada }) {
  return (
    <>
      <button type="button" onClick={c.onClick} disabled={c.carregando} data-tour="conectar-banco"
        className="mt-4 w-full h-[52px] rounded-[16px] inline-flex items-center justify-center gap-2 text-[15.5px] font-black transition-transform duration-100 active:scale-[0.97] disabled:opacity-60"
        style={{ background: "linear-gradient(180deg,#FFF1B3 0%,#FFC800 55%,#D9A800 100%)", color: "#1A1200" }}>
        {c.carregando ? <Loader2 className="w-[19px] h-[19px] animate-spin" /> : <Landmark className="w-[19px] h-[19px]" strokeWidth={2.4} />} {c.carregando ? "Abrindo…" : c.texto}
      </button>
      <p className="text-[12.5px] font-semibold text-center leading-snug mt-2" style={{ color: COR.suave }}>{c.nota}</p>
    </>
  );
}

/** `dia` = the latest day with sales, or null when there is none in the last 7 days.
 *  `chamada` null = no button here (the screen below already has the way to pay). */
export function HeroiSemBanco({ dia, hoje, chamada }: { dia: DiaConc | null; hoje: string; chamada: Chamada | null }) {
  if (!dia) {
    return (
      <Moldura>
        <p className="text-[11px] font-black tracking-[.14em]" style={{ color: COR.ouro }}>OPEN FINANCE</p>
        <p className="text-[32px] font-black leading-[1.12] tracking-[-.025em] mt-1.5">Você vende.<br /><span style={{ color: COR.ouro }}>O banco confere.</span></p>
        <p className="text-[14px] font-medium leading-snug mt-2.5" style={{ color: COR.suave }}>Cada Pix que cai aparece aqui, sem você anotar.</p>
        {chamada && <Botao c={chamada} />}
      </Moldura>
    );
  }
  const c = contaDoDia({ ...dia, caiu: null });
  const pixCartao = Math.max(0, Math.round((c.vendido - c.dinheiro - c.semForma) * 100) / 100);
  return (
    <Moldura>
      <p className="text-[11px] font-black tracking-[.14em]" style={{ color: COR.ouro }}>{dia.dia === hoje ? "HOJE VOCÊ VENDEU" : `DIA ${dia.dia.slice(8, 10)}/${dia.dia.slice(5, 7)} VOCÊ VENDEU`}</p>
      <div className="mt-1.5"><NumeroHeroi valor={c.vendido} cor={COR.texto} /></div>
      <p className="text-[22px] font-black leading-tight tracking-[-.015em] mt-1 mb-3.5" style={{ color: COR.ouro }}>Quanto já caiu no banco?</p>
      <BarraPartes partes={[{ valor: c.dinheiro, cor: COR_PARTE.dinheiro }, { valor: c.semForma, cor: COR_PARTE.mudo }, { valor: pixCartao, cor: COR_PARTE.aberto, tracejada: true }]} />
      <div className="mt-2">
        {c.dinheiro > 0 && <LinhaParte cor={COR_PARTE.dinheiro} nome="Em dinheiro, você marcou" valor={reais(c.dinheiro)} />}
        {c.semForma > 0 && <LinhaParte cor={COR_PARTE.mudo} nome="Sem forma ainda" apoio="Você diz no fechamento" valor={reais(c.semForma)} />}
        {pixCartao > 0 && <LinhaParte cor={COR_PARTE.aberto} tracejada nome="Em Pix e cartão, você marcou" valor={reais(pixCartao)} />}
        <div className="flex items-center gap-2.5 mt-1.5 pt-2.5" style={{ borderTop: "1px solid #2a2823" }}>
          <Lock className="w-[17px] h-[17px] shrink-0" style={{ color: COR.ouro }} />
          <span className="flex-1 text-[15px] font-extrabold">Caiu de verdade</span>
          <span className="rounded-[9px] px-3.5 py-0.5 text-[17px] font-black" style={{ color: COR.ouro, background: "#1c1810", border: `1px dashed ${COR.ouro}88` }}>R$ ?</span>
        </div>
      </div>
      {chamada && <Botao c={chamada} />}
    </Moldura>
  );
}

export function SenhaSegura() {
  return (
    <p className="flex items-center justify-center gap-1.5 text-[12.5px] font-bold -mt-1" style={{ color: COR.suave }}>
      <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: COR.ok }} /> A senha é digitada no seu banco. A VANT não vê.
    </p>
  );
}
