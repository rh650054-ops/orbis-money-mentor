/* 5 · Fôlego financeiro and 6 · Fluxo de caixa. Both read financas_home() as it is:
   fôlego = bank balance ÷ (fixed bills of the month ÷ 30); flow = bank entries and exits of the month
   (the same extrato_base month the Raio-X reads, so the two screens show the same numbers). */
import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Info, ShieldCheck } from "lucide-react";
import type { HomeFinancas } from "@/components/financas/FinancasHome";
import { Atalho, Cartao, COR, comSinal, reais, Valor } from "./pecas";

/** `parcial` (28/11): the fôlego keeps its calculation (financas_home), which counts every known
    balance; when some are not recent the card says so instead of hiding it. */
export function FolegoFinanceiro({ h, onPlanejar, parcial = false }: { h: HomeFinancas; onPlanejar: () => void; parcial?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const dias = h.folego_dias;
  const cor = dias == null ? COR.sub : dias < 7 ? COR.vermelho : dias < 15 ? COR.ouro : COR.verde;
  // 05/12 refino: icon, title and days on one line; what it means opens on a tap
  return (
    <section aria-label="Fôlego financeiro" className="orbis-card-in rounded-[18px] border px-4 py-3" style={{ background: COR.cartao, borderColor: COR.borda }}>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto((v) => !v)} className="w-full flex items-center gap-3 text-left active:opacity-80">
        <span className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0" style={{ background: "rgba(61,214,140,.1)", border: "1px solid rgba(61,214,140,.25)" }}>
          <ShieldCheck className="w-4 h-4" style={{ color: COR.verde }} aria-hidden />
        </span>
        <span className="flex-1 min-w-0 flex items-center gap-1.5 text-[15px] font-black" style={{ color: COR.texto }}>
          Fôlego financeiro <Info className="w-3.5 h-3.5 shrink-0" style={{ color: COR.mute }} aria-label="O que é" />
        </span>
        {dias != null && <span className="text-[20px] font-black tabular-nums shrink-0" style={{ color: cor }}>{dias} {dias === 1 ? "dia" : "dias"}</span>}
      </button>
      {dias != null && parcial && <p className="text-[12px] font-semibold mt-2" style={{ color: "#F2B43A" }}>Conta também saldos sem confirmação recente.</p>}
      {aberto && dias != null && (
        <p className="text-[12.5px] rounded-xl px-3 py-2 mt-2.5" style={{ color: COR.sub, background: "#1a1916" }}>
          Se você parar de vender, é o tempo que o saldo dos bancos paga só as suas contas fixas: saldo ÷ ({reais(h.fixas_mes)} no mês ÷ 30).
        </p>
      )}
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
    </section>
  );
}

/** 05/12 refino: one card with its title inside — bank money in and out this month, not the
    business cash result (that one is "Resultado de caixa", under Meu negócio). */
export function FluxoDeCaixa({ h, onVer, mes }: { h: HomeFinancas; onVer: () => void; mes?: string }) {
  const dif = h.entrou - h.saiu;
  return (
    <Cartao rotulo="Fluxo de caixa">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-black" style={{ color: COR.texto }}>Fluxo de caixa</h2>
        <span className="text-[12px] font-bold" style={{ color: COR.mute }}>{mes ? `${mes} · ` : ""}bancos</span>
      </div>
      <div className="grid grid-cols-2 gap-4 mt-3">
        <Valor rotulo="Entradas" valor={reais(h.entrou)} cor={COR.verde}
          icone={<ArrowDownLeft className="w-3.5 h-3.5" style={{ color: COR.verde }} aria-hidden />} />
        <Valor rotulo="Saídas" valor={reais(h.saiu)} cor={COR.vermelho}
          icone={<ArrowUpRight className="w-3.5 h-3.5" style={{ color: COR.vermelho }} aria-hidden />} />
      </div>
      <div className="flex items-baseline justify-between gap-3 mt-3 pt-3 border-t" style={{ borderColor: COR.linha }}>
        <span className="text-[12.5px] font-semibold" style={{ color: COR.sub }}>Entradas − saídas</span>
        <span className="text-[22px] font-black tabular-nums" style={{ color: dif < 0 ? COR.vermelho : COR.verde }}>{comSinal(dif)}</span>
      </div>
      <Atalho onClick={onVer}>Ver movimentações</Atalho>
    </Cartao>
  );
}
