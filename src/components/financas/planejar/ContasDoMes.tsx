/* MINHAS CONTAS (06/12, modelo aprovado: ícone, nome, "Vence dia X" / "Pago", valor, seta; o
   toque abre a folha da conta, que tem Paguei / Desfazer / Guardei). Antes:
   CONTAS DO MÊS — refino 05/10 (prompt do Mohamed + UX):
   • a prévia mostra só as PRÓXIMAS (as vencidas já estão no card logo acima);
   • cada linha lê na ordem nome + valor → status → reservado → ação;
   • o nome tem a largura toda (o botão fica embaixo, à direita), então não corta cedo;
   • "Ver todas" abre a lista em grupos: Vencidas / Próximas / Pagas este mês. */
import { useState } from "react";
import { AlertTriangle, ArrowUp, Check, ChevronRight, Plus } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { iconeDaCategoria } from "@/components/financas/analise/icones";
import { COR, Cartao, Folha, haptic } from "./ui";

const reais = (v: number) => formatCurrency(v).replace(/,00$/, "");
import type { ContaVM } from "./tipos";

const PROXIMAS = 4;

const status = (c: ContaVM) => {
  if (c.pagaCiclo && c.pagoBanco) {
    const d = c.pagoBanco.data ? ` ${c.pagoBanco.data.slice(8, 10)}/${c.pagoBanco.data.slice(5, 7)}` : "";
    return `paga pelo banco${c.pagoBanco.banco ? ` · ${c.pagoBanco.banco}` : ""}${d}`;
  }
  if (c.pagaCiclo) return "paga este mês";
  if (c.faturaAberta) return "fatura aberta · lance a compra";
  if (c.vencida) { const n = Math.abs(c.venceEm ?? 0); return n === 0 ? "Venceu hoje" : `Venceu há ${n} ${n === 1 ? "dia" : "dias"}`; }
  if (c.venceEm == null) return "sem vencimento";
  if (c.venceEm === 0) return "vence hoje";
  if (c.venceEm === 1) return "vence amanhã";
  return `vence em ${c.venceEm} dias`;
};

interface Acoes { onAbrir: (id: string) => void; onPaguei: (id: string) => Promise<boolean>; onResolver: (id: string) => void; onReabrir: (id: string) => void }

/** "Vence dia 10" (06/12 modelo): the due day of the month, from the days left */
const diaDoVencimento = (dias: number) => { const d = new Date(); d.setDate(d.getDate() + dias); return d.getDate(); };
const linhaStatus = (c: ContaVM) => {
  if (c.pagaCiclo) return c.pagoBanco ? status(c).replace(/^paga/, "Paga") : "Pago";
  if (c.vencida || c.faturaAberta || c.venceEm == null) return status(c).replace(/^./, (x) => x.toUpperCase());
  if (c.venceEm === 0) return "Vence hoje";
  if (c.venceEm === 1) return "Vence amanhã";
  return `Vence dia ${diaDoVencimento(c.venceEm)}`;
};

/** 06/12 (modelo aprovado): icon tile, name, due status, value, chevron. Tapping opens the
    account sheet, which keeps Paguei / Desfazer / Guardei / boleto / editar. */
function Linha({ c, a }: { c: ContaVM; a: Acoes }) {
  const I = iconeDaCategoria("", c.nome);
  const perto = !c.pagaCiclo && !c.vencida && c.venceEm != null && c.venceEm <= 7;
  const corStatus = c.pagaCiclo ? COR.verde : c.vencida ? COR.coral : perto ? COR.ouro : COR.mute;
  const corIcone = c.pagaCiclo ? COR.verde : c.vencida ? COR.coral : perto ? COR.ouro : "#bdb7ab";
  return (
    <button type="button" onClick={() => { haptic(); a.onAbrir(c.id); }}
      className="w-full flex items-center gap-3 py-3 border-t first:border-t-0 text-left transition-colors active:bg-white/[.03]" style={{ borderColor: "rgba(255,255,255,.06)" }}>
      <span aria-hidden className="w-10 h-10 rounded-[12px] shrink-0 flex items-center justify-center" style={{ background: "#1c1b18", border: `1px solid ${COR.borda}` }}>
        <I className="w-[18px] h-[18px]" strokeWidth={2} style={{ color: corIcone }} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-bold truncate" style={{ color: COR.texto }}>{c.nome}</span>
        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold mt-0.5" style={{ color: corStatus }}>
          {c.pagaCiclo ? <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3} /> : c.vencida ? <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} /> : null}
          <span className="truncate">{linhaStatus(c)}</span>
          {c.plano && !c.pagaCiclo && <span className="shrink-0 text-[10px] font-black uppercase tracking-[.06em] rounded-full px-1.5" style={{ background: "rgba(245,184,0,.12)", color: COR.ouro }}>plano</span>}
          {!c.pagaCiclo && c.coberta && <span className="shrink-0" style={{ color: COR.verde }}>· reservado</span>}
        </span>
      </span>
      <span className="text-[15px] font-black tabular-nums shrink-0" style={{ color: c.pagaCiclo ? COR.sub : COR.texto }}>{reais(c.valor)}</span>
      <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "#5c5850" }} aria-hidden />
    </button>
  );
}

function Grupo({ titulo, cor, contas, a }: { titulo: string; cor?: string; contas: ContaVM[]; a: Acoes }) {
  if (contas.length === 0) return null;
  return (
    <div>
      <p className="text-[11px] font-black uppercase tracking-[.14em] pt-1 pb-0.5" style={{ color: cor ?? COR.mute }}>{titulo} · {contas.length}</p>
      {contas.map((c) => <Linha key={c.id} c={c} a={a} />)}
    </div>
  );
}

export function ContasDoMes({ contas, onAdicionar, onVerVencidas, ...a }: { contas: ContaVM[]; onAdicionar: () => void; onVerVencidas: () => void } & Acoes) {
  const [todas, setTodas] = useState(false);
  const vencidas = contas.filter((c) => c.vencida);
  const proximas = contas.filter((c) => !c.vencida && !c.pagaCiclo);
  const pagas = contas.filter((c) => c.pagaCiclo);
  const visiveis = [...proximas, ...pagas].slice(0, PROXIMAS);
  const fechaE = (fn: (id: string) => void) => (id: string) => { setTodas(false); fn(id); };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <p className="text-[19px] font-black" style={{ color: COR.texto }}>Minhas contas</p>
          {contas.length > 0 && (
            <p className="text-[13px] font-medium mt-0.5" style={{ color: COR.mute }}>
              {contas.length} {contas.length === 1 ? "conta" : "contas"}
              {vencidas.length > 0 ? ` · ${vencidas.length} ${vencidas.length === 1 ? "vencida" : "vencidas"}` : ""} · {proximas.length} {proximas.length === 1 ? "próxima" : "próximas"}
            </p>
          )}
        </div>
        <button type="button" onClick={onAdicionar} className="min-h-11 px-3 -mr-2 rounded-[12px] inline-flex items-center gap-1 text-[14px] font-bold transition-[transform,background-color] active:scale-[0.98] active:bg-white/[.05]" style={{ color: COR.ouro }}>
          <Plus className="w-4 h-4" strokeWidth={2.8} />Adicionar
        </button>
      </div>

      <Cartao className="py-1">
        {contas.length === 0 ? (
          <button type="button" onClick={onAdicionar} className="w-full text-left py-3">
            <p className="text-[16px] font-semibold" style={{ color: COR.texto }}>Nenhuma conta ainda.</p>
            <p className="text-[14px] mt-1" style={{ color: COR.sub }}>Aluguel, luz, cartão: cadastra e a Vant diz quanto guardar por dia.</p>
          </button>
        ) : (
          <>
            {vencidas.length > 0 && (
              <button type="button" onClick={onVerVencidas} className="w-full h-10 flex items-center gap-1.5 text-[13px] font-semibold rounded-[10px] transition-colors active:bg-white/[.04]" style={{ color: COR.coral }}>
                <ArrowUp className="w-4 h-4" strokeWidth={2.4} />
                {vencidas.length === 1 ? "1 vencida no card acima" : `${vencidas.length} vencidas no card acima`}
              </button>
            )}
            <div className={vencidas.length > 0 ? "border-t" : undefined} style={{ borderColor: "rgba(255,255,255,.06)" }}>
              {visiveis.map((c) => <Linha key={c.id} c={c} a={a} />)}
              {visiveis.length === 0 && <p className="py-3 text-[14px]" style={{ color: COR.sub }}>Nenhuma outra conta por vir este mês.</p>}
            </div>
            {contas.length > visiveis.length && (
              <button type="button" onClick={() => setTodas(true)} className="w-full h-11 border-t flex items-center justify-center text-[13.5px] font-bold transition-colors active:bg-white/[.04]" style={{ borderColor: "rgba(255,255,255,.06)", color: COR.ouro }}>
                Ver todas as contas
              </button>
            )}
          </>
        )}
      </Cartao>

      <Folha open={todas} onOpenChange={setTodas} titulo="Contas do mês" subtitulo={`${contas.length} contas`} alta>
        <div className="flex flex-col gap-2">
          <Grupo titulo="Vencidas" cor={COR.coral} contas={vencidas} a={{ ...a, onAbrir: fechaE(a.onAbrir), onResolver: fechaE(a.onResolver) }} />
          <Grupo titulo="Próximas" contas={proximas} a={{ ...a, onAbrir: fechaE(a.onAbrir), onResolver: fechaE(a.onResolver) }} />
          <Grupo titulo="Pagas este mês" cor={COR.verde} contas={pagas} a={{ ...a, onAbrir: fechaE(a.onAbrir), onResolver: fechaE(a.onResolver) }} />
        </div>
      </Folha>
    </div>
  );
}
