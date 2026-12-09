/* Resumo · Mês Blindado (replaces the look of "Prioridade de hoje", 04/12). Every number and action
   comes from the page, exactly as before: the month progress uses the Planejar formula (lib/mes-blindado)
   and "a guardar hoje" is the same restante as the old card. The amount TO save today is never shown
   as saved: it only becomes "guardou" after the vendor taps the button.
   05/12 refino (Rick): compact card — header, bar, "guardado X de Y", today's amount with the
   Guardar button beside it, Planejamento / Progresso as links. Same props and actions. */
import { Check, ChevronRight, RotateCcw } from "lucide-react";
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

const casca = "orbis-card-in rounded-[18px] border px-4 py-3.5 flex flex-col";
const fundo = { background: "linear-gradient(170deg,#17130a 0%,#121211 70%)", borderColor: "rgba(245,184,0,.32)" };

const link = "min-h-9 inline-flex items-center gap-0.5 text-[12.5px] font-bold active:opacity-70";

/** 05/12 refino: Planejamento / Progresso (and "Desfazer") as small links on one row. */
function Links({ p }: { p: MesBlindadoResumoProps }) {
  return (
    <div className="flex items-center gap-4 mt-1.5 -mb-1.5">
      <button type="button" onClick={p.onPlanejar} className={link} style={{ color: COR.sub }}>Planejamento<ChevronRight className="w-3.5 h-3.5" aria-hidden /></button>
      <button type="button" onClick={p.onProgresso} className={link} style={{ color: COR.sub }}>Progresso<ChevronRight className="w-3.5 h-3.5" aria-hidden /></button>
      {p.podeDesfazer && (
        <button type="button" onClick={p.onDesfazer} aria-label={'Desfazer o último "Guardei"'} className={`${link} ml-auto`} style={{ color: COR.mute }}>
          <RotateCcw className="w-3.5 h-3.5 mr-1" aria-hidden />Desfazer
        </button>
      )}
    </div>
  );
}

export function MesBlindadoResumo(p: MesBlindadoResumoProps) {
  const din = (v: number) => (p.oculto ? MASCARA : reais(v));
  if (p.carregando) {
    return (
      <section aria-label="Mês Blindado" aria-busy="true" className={casca} style={fundo}>
        <Cabeca p={{ ...p, sequencia: 0, mes: { ...p.mes, custo: 0 } }} />
        <div className="h-1.5 rounded-full mt-3 animate-pulse" style={{ background: "#2a2210" }} />
        <div className="h-10 rounded-xl mt-3 animate-pulse" style={{ background: "#1f1c14" }} />
      </section>
    );
  }
  if (!p.temPlanejamento) {
    return (
      <section aria-label="Mês Blindado" className={casca} style={fundo}>
        <Cabeca p={p} />
        <p className="text-[12.5px] mt-2" style={{ color: COR.sub }}>Cadastre uma conta ou um objetivo e a VANT calcula quanto separar por dia.</p>
        <button type="button" onClick={p.onPlanejar} className="w-full h-10 mt-3 rounded-xl font-black text-[13.5px] active:scale-[0.98] transition"
          style={{ background: COR.ouro, color: "#1a1305" }}>Configurar planejamento</button>
      </section>
    );
  }

  const podeGuardar = !p.diaFechado && p.diaDeTrabalho && p.restante > 0;
  const hoje = p.diaFechado
    ? (
      <div className="flex items-center justify-between gap-3 min-h-10">
        <p className="flex items-center gap-1.5 text-[13.5px] font-black tabular-nums" style={{ color: COR.verde }}>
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
        <div className="flex items-center justify-between gap-3 min-h-10">
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold leading-none" style={{ color: COR.sub }}>A guardar hoje</p>
            <p className="text-[18px] font-black tabular-nums truncate leading-tight mt-1" style={{ color: p.restante > 0 ? COR.ouro : COR.verde }}>
              {p.restante > 0 ? din(p.restante) : "Nada hoje"}
            </p>
          </div>
          {podeGuardar && (
            <button type="button" onClick={p.onGuardei} aria-label={`Guardar ${din(p.restante)}`}
              className="h-10 px-5 rounded-xl font-black text-[13.5px] flex items-center gap-1.5 shrink-0 active:scale-[0.98] transition"
              style={{ background: COR.ouro, color: "#1a1305" }}>
              <Check className="w-4 h-4" strokeWidth={3} aria-hidden />Guardar
            </button>
          )}
        </div>
      )
      : <p className="text-[12.5px] min-h-10 flex items-center" style={{ color: COR.sub }}>Hoje é seu descanso.</p>;

  return (
    <section aria-label="Mês Blindado" className={casca} style={fundo}>
      <Cabeca p={p} />
      <Progresso p={p} din={din} />
      <div className="mt-3">{hoje}</div>
      <Links p={p} />
    </section>
  );
}
