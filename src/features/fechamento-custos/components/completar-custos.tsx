/* "Completar custos" (04/12/2026): the days sold without a known cost, each one closed with the same
   step as the end of the Foco (only what is missing is asked). For days the Foco closed
   automatically, or days before the step existed. */
import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { Gaveta } from "@/shared/components/gaveta";
import { formatCurrency } from "@/shared/lib/utils";
import type { FechamentoCustos } from "../api/fechamento-custos-schema";
import { useDiasSemCusto } from "../api/use-dias-sem-custo";
import { useSalvarFechamentoCustos } from "../api/use-fechamento-custos";
import { cobertoNaPrevia, paraSalvar, semRespostas, type Respostas } from "../lib/previa";
import { CustoDasVendas } from "./custo-das-vendas";

const diaCurto = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }).replace(".", "");

function Dia({ e }: { e: FechamentoCustos }) {
  const [aberto, setAberto] = useState(false);
  const [r, setR] = useState<Respostas>(semRespostas);
  const salvar = useSalvarFechamentoCustos();
  const args = paraSalvar(e, r);
  const semCusto = e.vendas_sem_produto.valor + e.vendas_produto_sem_custo;
  return (
    <li className="rounded-[14px] border" style={{ borderColor: "var(--orbis-line)" }}>
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="w-full flex items-center gap-3 px-4 py-3 text-left">
        <span className="flex-1 min-w-0">
          <b className="block text-[14px] font-semibold capitalize">{diaCurto(e.dia)}</b>
          <small className="block text-[12px]" style={{ color: "var(--orbis-fg-3)" }}>{formatCurrency(semCusto)} vendidos sem custo</small>
        </span>
        <ChevronRight className={`w-4 h-4 transition-transform ${aberto ? "rotate-90" : ""}`} style={{ color: "var(--orbis-gold)" }} />
      </button>
      {aberto && (
        <div className="px-0 pb-3">
          <CustoDasVendas e={e} r={r} onChange={setR} />
          <div className="px-4">
            <button type="button" disabled={!args || salvar.isPending} onClick={() => args && void salvar.mutateAsync(args)}
              className="w-full h-11 mt-3 rounded-[12px] font-black text-[14px] disabled:opacity-50" style={{ background: "var(--orbis-gold)", color: "#1a1305" }}>
              {salvar.isPending ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : cobertoNaPrevia(e, r) ? "Salvar custo do dia" : "Salvar o que já sei"}
            </button>
            {salvar.isError && <p className="text-[12px] mt-2" style={{ color: "#FF6B5E" }}>Não deu pra salvar. Tenta de novo.</p>}
          </div>
        </div>
      )}
    </li>
  );
}

export function CompletarCustos({ userId, open, onOpenChange }: { userId: string | undefined; open: boolean; onOpenChange: (v: boolean) => void }) {
  const dias = useDiasSemCusto(userId, open);
  return (
    <Gaveta open={open} onOpenChange={onOpenChange} titulo="Completar custos">
      <div className="px-5 pt-2 pb-8">
        <h2 className="text-[18px] font-black">Completar custos</h2>
        <p className="text-[13px] mt-1" style={{ color: "var(--orbis-fg-2)" }}>Dias com venda sem custo. Os custos que a VANT já sabe entram sozinhos; só falta o resto.</p>
        {dias.isLoading && <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin" style={{ color: "var(--orbis-fg-3)" }} /></div>}
        {dias.isError && <p className="text-[13px] mt-4" style={{ color: "var(--orbis-fg-2)" }}>Não consegui carregar os dias agora.</p>}
        {dias.data && dias.data.length === 0 && <p className="text-[13px] mt-4" style={{ color: "var(--orbis-ok)" }}>Todos os dias dos últimos 31 já têm custo.</p>}
        {dias.data && dias.data.length > 0 && <ul className="mt-4 flex flex-col gap-2.5">{dias.data.map((e) => <Dia key={e.dia} e={e} />)}</ul>}
      </div>
    </Gaveta>
  );
}
