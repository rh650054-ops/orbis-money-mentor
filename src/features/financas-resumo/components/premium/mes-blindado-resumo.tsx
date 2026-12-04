/* Resumo · Mês Blindado (replaces the look of "Prioridade de hoje", 04/12). Every number and action
   comes from the page, exactly as before: the month progress uses the Planejar formula (lib/mes-blindado)
   and "a guardar hoje" is the same restante as the old card. The amount TO save today is never shown
   as saved: it only becomes "guardou" after the vendor taps the button. */
import { Check, RotateCcw } from "lucide-react";
import { COR, reais } from "../pecas";
import type { PrioridadeProps } from "../prioridade-hoje";
import type { MesBlindado } from "../../lib/mes-blindado";
import { Cabeca, Progresso } from "./mes-blindado-partes";

const MASCARA = "R$ •••••";

export interface MesBlindadoResumoProps extends PrioridadeProps {
  mes: MesBlindado;
  oculto: boolean;
  onProgresso: () => void;
}

/** What today's amount pays for: the same three sentences as the old card (explicacao). */
export function porque(p: Pick<PrioridadeProps, "contas" | "objetivos">, din: (v: number) => string): string {
  if (p.contas > 0 && p.objetivos > 0) return `Contas ${din(p.contas)} · objetivos ${din(p.objetivos)}`;
  if (p.objetivos > 0) return "Para seus objetivos andarem no prazo";
  return "Para manter suas contas em dia";
}

const casca = "orbis-card-in rounded-[20px] border p-[18px] flex flex-col";
const fundo = { background: "linear-gradient(170deg,#17130a 0%,#121211 70%)", borderColor: "rgba(245,184,0,.32)" };

const pequeno = "flex-1 h-10 rounded-xl text-[12.5px] font-bold active:scale-[0.98] transition";

function Acoes({ p, principal }: { p: MesBlindadoResumoProps; principal?: React.ReactNode }) {
  return (
    <>
      {principal}
      <div className="flex gap-2 mt-2">
        <button type="button" onClick={p.onPlanejar} className={pequeno} style={{ border: `1px solid ${COR.borda}`, color: COR.texto }}>Planejamento</button>
        <button type="button" onClick={p.onProgresso} className={pequeno} style={{ border: `1px solid ${COR.borda}`, color: COR.texto }}>Progresso</button>
      </div>
    </>
  );
}

export function MesBlindadoResumo(p: MesBlindadoResumoProps) {
  const din = (v: number) => (p.oculto ? MASCARA : reais(v));
  if (p.carregando) {
    return (
      <section aria-label="Mês Blindado" aria-busy="true" className={casca} style={fundo}>
        <Cabeca p={{ ...p, sequencia: 0, mes: { ...p.mes, custo: 0 } }} />
        <div className="h-2 rounded-full mt-4 animate-pulse" style={{ background: "#2a2210" }} />
        <div className="h-10 rounded-xl mt-4 animate-pulse" style={{ background: "#1f1c14" }} />
      </section>
    );
  }
  if (!p.temPlanejamento) {
    return (
      <section aria-label="Mês Blindado" className={casca} style={fundo}>
        <Cabeca p={p} />
        <p className="text-[14px] font-bold mt-3" style={{ color: COR.texto }}>Seu planejamento ainda não está pronto</p>
        <p className="text-[12.5px] mt-1" style={{ color: COR.sub }}>Cadastre uma conta ou um objetivo e a VANT calcula quanto separar por dia.</p>
        <button type="button" onClick={p.onPlanejar} className="w-full h-11 mt-3 rounded-xl font-black text-[14px] active:scale-[0.98] transition"
          style={{ background: COR.ouro, color: "#1a1305" }}>Configurar planejamento</button>
      </section>
    );
  }

  const podeGuardar = !p.diaFechado && p.diaDeTrabalho && p.restante > 0;
  const hoje = p.diaFechado
    ? (
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[14px] font-black tabular-nums" style={{ color: COR.verde }}>
          <Check className="w-4 h-4" strokeWidth={3} aria-hidden />{p.guardouHoje > 0 ? `Guardou ${din(p.guardouHoje)} hoje` : "Já guardou hoje"}
        </p>
        <button type="button" onClick={p.onDesfazer} aria-label="Reverter o guardar de hoje" title="Reverter o guardar de hoje"
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 active:scale-90 transition" style={{ border: `1px solid ${COR.borda}`, color: COR.sub }}>
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    )
    : p.diaDeTrabalho
      ? (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[12.5px] font-semibold" style={{ color: COR.sub }}>A guardar hoje</span>
            <span className="text-[20px] font-black tabular-nums truncate" style={{ color: COR.ouro }}>{din(p.restante)}</span>
          </div>
          <p className="text-[12px] mt-0.5 tabular-nums" style={{ color: COR.mute }}>
            {porque(p, din)}
            {p.sequencia === 0 && p.pctDoLucro != null && ` · ${p.pctDoLucro}% do lucro de hoje`}
          </p>
        </>
      )
      : <p className="text-[12.5px]" style={{ color: COR.sub }}>Hoje é seu descanso. Vendeu mesmo assim? Registre no DEFCON e o valor aparece.</p>;

  return (
    <section aria-label="Mês Blindado" className={casca} style={fundo}>
      <Cabeca p={p} />
      <Progresso p={p} din={din} />
      <div className="my-3.5 h-px" style={{ background: COR.linha }} />
      {hoje}
      {!p.diaFechado && (p.guardouHoje > 0 || (p.mes.custo > 0 && !p.mes.blindado)) && (
        <p className="text-[12px] mt-1 tabular-nums" style={{ color: COR.mute }}>
          {p.guardouHoje > 0 && `Já guardou hoje ${din(p.guardouHoje)}`}
          {p.guardouHoje > 0 && p.mes.custo > 0 && !p.mes.blindado && " · "}
          {p.mes.custo > 0 && !p.mes.blindado && `Falta no mês ${din(p.mes.falta)}`}
        </p>
      )}
      <Acoes p={p} principal={
        <>
          {podeGuardar && (
            <button type="button" onClick={p.onGuardei} className="w-full h-11 mt-3.5 rounded-xl font-black text-[14px] flex items-center justify-center gap-2 active:scale-[0.98] transition"
              style={{ background: COR.ouro, color: "#1a1305" }}>
              <Check className="w-4 h-4" strokeWidth={3} aria-hidden />Guardar {din(p.restante)}
            </button>
          )}
          {p.podeDesfazer && (
            <button type="button" onClick={p.onDesfazer} className="w-full h-9 mt-2 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5"
              style={{ color: COR.sub }}>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden />Desfazer o último "Guardei"
            </button>
          )}
          {!podeGuardar && <div className="mt-1.5" />}
        </>
      } />
    </section>
  );
}
