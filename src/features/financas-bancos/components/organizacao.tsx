/* 4 · Conectar outro banco and 5 · Organização financeira (cartões, dinheiro guardado, dívidas).
   Figures come from financas_painel() exactly as the old three rows used them; each row opens the
   same drawer as before (the inner screens are not redesigned in this stage). */
import { ChevronRight, CreditCard, Landmark, Loader2, PiggyBank, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { AbaPainel, Painel } from "@/components/financas/FinancasPainel";
import { Cartao, COR } from "@/features/financas-resumo";
import { dinheiro } from "../lib/ocultar";
import { linhasDaOrganizacao } from "../lib/organizacao";

export function ConectarBanco({ ligando, onLigar }: { ligando: boolean; onLigar: () => void }) {
  return (
    <button type="button" onClick={onLigar} disabled={ligando}
      className="w-full min-h-16 rounded-[20px] px-[18px] py-3 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
      style={{ border: "1px solid rgba(245,184,0,.4)", background: "linear-gradient(100deg,rgba(245,184,0,.14) 0%,rgba(245,184,0,.03) 70%)" }}>
      <span className="w-10 h-10 rounded-[12px] shrink-0 grid place-items-center" style={{ background: "rgba(245,184,0,.16)", boxShadow: "0 0 20px -6px rgba(245,184,0,.6)" }}>
        {ligando ? <Loader2 className="w-4 h-4 animate-spin" style={{ color: COR.ouro }} /> : <Plus className="w-4 h-4" strokeWidth={2.6} style={{ color: COR.ouro }} />}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14.5px] font-black" style={{ color: COR.ouro }}>{ligando ? "Abrindo o banco…" : "Conectar outro banco"}</span>
        {!ligando && <span className="block text-[12px]" style={{ color: COR.sub }}>Todo o seu dinheiro num lugar só</span>}
      </span>
      <ChevronRight className="w-4 h-4" style={{ color: COR.ouro }} aria-hidden />
    </button>
  );
}

function Linha({ icone, titulo, valor, sub, cor, tinta, oculto, onClick, primeira }: {
  icone: ReactNode; titulo: string; valor: number | null; sub: string; cor: string; tinta: string; oculto: boolean; onClick: () => void; primeira: boolean;
}) {
  return (
    <button type="button" onClick={onClick} className="w-full flex items-center gap-3 py-3 text-left active:opacity-70"
      style={{ borderTop: primeira ? "none" : `1px solid ${COR.linha}` }}>
      <span className="w-10 h-10 rounded-[12px] shrink-0 grid place-items-center" style={{ background: `rgba(${tinta},.11)`, border: `1px solid rgba(${tinta},.24)` }}>{icone}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14.5px] max-[359px]:text-[14px] font-black leading-tight" style={{ color: COR.texto }}>{titulo}</span>
        <span className="block text-[12px] truncate max-[359px]:whitespace-normal" style={{ color: COR.mute }}>{sub}</span>
      </span>
      {valor != null && <span className="text-[15px] font-black tabular-nums shrink-0" style={{ color: valor > 0 ? cor : COR.texto }}>{dinheiro(valor, oculto)}</span>}
      <ChevronRight className="w-4 h-4 shrink-0 max-[359px]:hidden" style={{ color: COR.mute }} aria-hidden />
    </button>
  );
}

export function OrganizacaoFinanceira({ p, oculto, abrir }: { p: Painel; oculto: boolean; abrir: (a: AbaPainel) => void }) {
  const l = linhasDaOrganizacao(p);
  return (
    <Cartao rotulo="Organização financeira" style={{ background: "linear-gradient(170deg,#141310 0%,#0f0f0e 60%)" }}>
      <div className="-my-2">
        <Linha primeira icone={<CreditCard className="w-[18px] h-[18px]" style={{ color: COR.ouro }} />} titulo="Cartões"
          valor={l.cartao.valor} sub={l.cartao.sub} cor={COR.texto} tinta="245,184,0" oculto={oculto} onClick={() => abrir("cartao")} />
        <Linha primeira={false} icone={<PiggyBank className="w-[18px] h-[18px]" style={{ color: COR.verde }} />} titulo="Dinheiro guardado"
          valor={l.guardado.valor} sub={l.guardado.sub} cor={COR.verde} tinta="61,214,140" oculto={oculto} onClick={() => abrir("guardado")} />
        <Linha primeira={false} icone={<Landmark className="w-[18px] h-[18px]" style={{ color: COR.vermelho }} />} titulo="Dívidas"
          valor={l.dividas.valor} sub={l.dividas.sub} cor={COR.vermelho} tinta="255,107,94" oculto={oculto} onClick={() => abrir("dividas")} />
      </div>
    </Cartao>
  );
}
