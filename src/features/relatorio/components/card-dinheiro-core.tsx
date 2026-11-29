/* E8 (Rick, 29/11/2026): the money card for an account on the VANT Financial Core. Same look as
   CardDinheiro; the order is the approved one and every value says where it comes from. The
   profit comes straight from the Core with its seal; no bar that mixes different bases. */
import { AnimatedNumber } from "@/shared/motion";
import type { FinanceiroMes } from "@/features/financas-resumo";
import type { Resumo } from "../lib/derivar";
import { dinheiroCore, type LinhaCore, type Selo } from "../lib/dinheiro-core";
import { brl, rotuloPeriodo, tituloDinheiro } from "../lib/periodo";
import { COR, Cartao, Chip, Linha } from "./ui-bits";

const ICONE: Record<string, [string, string, string?]> = {
  vendeu: ["=", COR.cinzaClaro, COR.fg2], caiu: ["↓", COR.ok, COR.ok], receber: ["…", COR.cinzaClaro, COR.fg2],
  calotes: ["×", COR.calote, COR.calote], custos: ["−", COR.custo, COR.custo], margem: ["%", COR.cinzaClaro, COR.fg2],
  compras: ["□", COR.cinzaClaro, COR.fg2], caixa: ["$", COR.ok],
};
const COR_SELO: Record<Selo, string> = { Calculado: COR.ok, Estimado: COR.gold, Incompleto: COR.cinzaClaro };

function valorDe(l: LinhaCore) {
  if (l.faixa) return `${l.faixa[0]}% a ${l.faixa[1]}%`;
  if (l.valor == null) return "—";
  if (l.chave === "margem") return `${l.valor}%`;
  return (["custos", "cmv", "transporte", "alimentacao", "outros", "calotes"].includes(l.chave) || l.chave.startsWith("cat:")) && l.valor > 0 ? `− ${brl(l.valor)}` : brl(l.valor);
}

function SubLinha({ l }: { l: LinhaCore }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-white/[.07] py-2 pl-[26px]">
      <span className="min-w-0 text-[13px] text-muted-foreground">{l.titulo}<small className="block text-[11px] text-muted-foreground/80">{l.origem}</small></span>
      <span className="orbis-num whitespace-nowrap text-right text-[14px] font-bold" style={{ color: COR.custo }}>{valorDe(l)}</span>
    </div>
  );
}

export function CardDinheiroCore({ r, f }: { r: Resumo; f: FinanceiroMes }) {
  const d = dinheiroCore(f, r.dinheiro.caiu);
  const antes = d.linhas.filter((l) => !["margem", "compras", "caixa"].includes(l.chave));
  const depois = d.linhas.filter((l) => ["margem", "compras", "caixa"].includes(l.chave));
  const linha = (l: LinhaCore) => {
    if (l.sub) return <SubLinha key={l.chave} l={l} />;
    const [icone, cor, valorCor] = ICONE[l.chave] ?? ["·", COR.cinzaClaro];
    return <Linha key={l.chave} icone={icone} iconeCor={cor} titulo={l.titulo} sub={l.origem} valor={valorDe(l)} valorCor={valorCor}
      negrito={l.chave === "caixa"} valorGrande={l.chave === "caixa"} />;
  };
  const lucroTexto = d.lucro.valor == null ? "—" : d.lucro.faixa ? `${brl(d.lucro.faixa[0])} a ${brl(d.lucro.faixa[1])}` : brl(d.lucro.valor);
  return (
    <Cartao dourado className="orbis-num">
      <div className="flex items-baseline justify-between gap-2">
        <span className="orbis-label text-[11px] font-bold uppercase tracking-[.1em]">{tituloDinheiro(r.periodo)}</span>
        <span className="text-xs text-muted-foreground">{rotuloPeriodo(r.periodo)}</span>
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <AnimatedNumber value={d.caiu} format={(n) => brl(n)} className="block text-[28px] font-bold leading-none tracking-tight" />
          <div className="mt-1 text-[11.5px] text-muted-foreground">já caiu no seu bolso</div>
        </div>
        <Chip delta={r.dinheiro.delta} curto />
      </div>
      <div className="mt-3">{antes.map(linha)}</div>
      <div className="mt-1.5 rounded-[14px] border p-3" style={{ borderColor: "rgba(245,184,0,.34)", background: "rgba(245,184,0,.06)" }}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[14px] font-extrabold">Lucro</span>
          <span className="rounded-full border px-2 py-0.5 text-[10.5px] font-black uppercase tracking-[.12em]"
            style={{ color: COR_SELO[d.lucro.selo], borderColor: COR_SELO[d.lucro.selo] }}>{d.lucro.selo}</span>
        </div>
        <p className="mt-1.5 text-[22px] font-black leading-tight" style={{ color: d.lucro.valor == null ? COR.cinzaClaro : COR.gold }}>{lucroTexto}</p>
        <p className="mt-1 text-[11.5px] text-muted-foreground">Financial Core · vendeu − custos e despesas − calotes confirmados</p>
      </div>
      <div className="mt-1">{depois.map(linha)}</div>
    </Cartao>
  );
}
