/* 5 · Fôlego financeiro and 6 · Fluxo de caixa. Both read financas_home() as it is:
   fôlego = bank balance ÷ (fixed bills of the month ÷ 30); flow = bank entries and exits of the month
   (the same extrato_base month the Raio-X reads, so the two screens show the same numbers). */
import { ArrowDownLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import type { HomeFinancas } from "@/components/financas/FinancasHome";
import { Atalho, COR, comSinal, reais } from "./pecas";
import { LinhaResumo } from "./linha-resumo";

/** `parcial` (28/11): the fôlego keeps its calculation (financas_home), which counts every known
    balance; when some are not recent the card says so instead of hiding it. */
export function FolegoFinanceiro({ h, onPlanejar, parcial = false }: { h: HomeFinancas; onPlanejar: () => void; parcial?: boolean }) {
  const dias = h.folego_dias;
  const cor = dias == null ? COR.sub : dias < 7 ? COR.vermelho : dias < 15 ? COR.ouro : COR.verde;
  // 05/12 refino (Raio-X look): icon, title and days on one row; what it means opens on a tap
  return (
    <LinhaResumo rotulo="Fôlego financeiro" titulo="Fôlego financeiro" sub="Se você parar de vender"
      icone={<ShieldCheck className="w-4 h-4" style={{ color: COR.verde }} />}
      valor={dias != null ? `${dias} ${dias === 1 ? "dia" : "dias"}` : undefined} corValor={cor}
      explicacao={dias != null ? <>Tempo que o saldo dos bancos paga só as suas contas fixas: saldo ÷ ({reais(h.fixas_mes)} no mês ÷ 30).</> : undefined}>
      {dias != null && parcial && <p className="text-[12px] font-semibold mt-2" style={{ color: "#F2B43A" }}>Conta também saldos sem confirmação recente.</p>}
      {dias == null && (h.fixas_mes > 0 ? (
        <p className="text-[12.5px] mt-2" style={{ color: COR.sub }}>
          {h.tem_saldo && (h.saldo ?? 0) <= 0 ? "Sem saldo positivo nos bancos, não há fôlego para contar." : "Aparece quando o saldo for lido."}
        </p>
      ) : (
        <>
          <p className="text-[12.5px] mt-2" style={{ color: COR.sub }}>Cadastre suas contas fixas (aluguel, luz, celular) para ver quantos dias você aguenta.</p>
          <Atalho onClick={onPlanejar}>Cadastrar contas fixas</Atalho>
        </>
      ))}
    </LinhaResumo>
  );
}

/** 05/12 refino (Raio-X look): one card — the difference first, entradas / saídas under it.
    Bank money in and out this month, not the business cash result ("Resultado de caixa"). */
export function FluxoDeCaixa({ h, onVer, mes }: { h: HomeFinancas; onVer: () => void; mes?: string }) {
  const dif = h.entrou - h.saiu;
  return (
    <section aria-label="Fluxo de caixa" className="orbis-card-in rounded-[18px] border px-4 pt-3.5 pb-2" style={{ background: COR.cartao, borderColor: COR.borda }}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13.5px] font-black" style={{ color: COR.texto }}>Fluxo de caixa</h2>
        <span className="text-[11.5px] font-semibold" style={{ color: COR.mute }}>{mes ? `${mes} · ` : ""}bancos</span>
      </div>
      <p className="text-[11.5px] mt-2.5" style={{ color: COR.sub }}>Diferença entre entradas e saídas</p>
      <p className="text-[28px] font-black tabular-nums leading-tight" style={{ color: dif < 0 ? COR.vermelho : COR.verde }}>{comSinal(dif)}</p>
      <div className="grid grid-cols-2 gap-4 mt-3 pt-3 border-t" style={{ borderColor: COR.linha }}>
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[11.5px] font-semibold" style={{ color: COR.verde }}><ArrowDownLeft className="w-3.5 h-3.5" aria-hidden />Entradas</p>
          <p className="text-[15px] font-black tabular-nums mt-0.5" style={{ color: COR.texto }}>{reais(h.entrou)}</p>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[11.5px] font-semibold" style={{ color: COR.vermelho }}><ArrowUpRight className="w-3.5 h-3.5" aria-hidden />Saídas</p>
          <p className="text-[15px] font-black tabular-nums mt-0.5" style={{ color: COR.texto }}>{reais(h.saiu)}</p>
        </div>
      </div>
      <Atalho onClick={onVer}>Ver movimentações</Atalho>
    </section>
  );
}
