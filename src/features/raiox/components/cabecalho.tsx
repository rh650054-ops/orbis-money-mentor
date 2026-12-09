/* 1 · Header (06/12 redesign, approved mockup): title + search icon on one line, compact month
   selector (‹ 📅 Dezembro de 2026 ›) stepping through the months that have movements. */
import { CalendarDays, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { COR, haptic } from "@/components/financas/planejar/ui";

const nomeMes = (iso: string) => {
  const s = new Date(`${iso.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1); // "Dezembro de 2026"
};

export function Cabecalho({ mes, meses, onMes, onBuscar }: {
  mes: string; atual?: string; meses: string[]; onMes: (m: string) => void; onBuscar: () => void;
}) {
  const i = meses.indexOf(mes);
  const antes = i > 0 ? meses[i - 1] : undefined;
  const depois = i >= 0 && i < meses.length - 1 ? meses[i + 1] : undefined;
  const seta = "w-10 h-10 shrink-0 rounded-[10px] flex items-center justify-center transition-colors active:bg-white/[.06] disabled:opacity-25";
  return (
    <header className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[19px] font-black leading-tight" style={{ color: COR.texto }}>Raio-X financeiro</h1>
        <button type="button" onClick={() => { haptic(); onBuscar(); }} aria-label="Buscar movimentação e filtrar"
          className="w-10 h-10 -mr-2 rounded-[12px] flex items-center justify-center transition-colors active:bg-white/[.06]" style={{ color: COR.sub }}>
          <Search className="w-[18px] h-[18px]" />
        </button>
      </div>
      <div className="flex items-center gap-1 rounded-[14px] border px-1" style={{ background: COR.surface2, borderColor: COR.borda }} role="group" aria-label="Mês">
        <button type="button" className={seta} disabled={!antes} aria-label="Mês anterior" onClick={() => { if (antes) { haptic(); onMes(antes); } }} style={{ color: COR.sub }}>
          <ChevronLeft className="w-4 h-4" />
        </button>
        <p className="flex-1 flex items-center justify-center gap-2 text-[13.5px] font-black" style={{ color: COR.texto }} aria-live="polite">
          <CalendarDays className="w-4 h-4" style={{ color: COR.ouro }} aria-hidden /> {nomeMes(mes)}
        </p>
        <button type="button" className={seta} disabled={!depois} aria-label="Próximo mês" onClick={() => { if (depois) { haptic(); onMes(depois); } }} style={{ color: COR.sub }}>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
