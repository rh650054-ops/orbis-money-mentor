/* 08/12 (Rick): when the monthly goal asks more per day than the 04/11 ceiling allows
   (1.3 × what he really sells), the DEFCON shows both numbers, so editing the goal always
   shows up on screen, while the day's goal stays reachable. */
import type { MetaDoDia } from "@/shared/lib/meta-viavel";
import { brl0 } from "./foco-tipos";

/** The planning goal per day vs the goal the VANT suggests, or null when they agree. */
export function metaPedeSugere(m: MetaDoDia | null, metaHoje: number): { pede: number; sugere: number } | null {
  if (!m || m.modo !== "padrao" || m.status === "aprendendo" || !(m.metaMensal > 0)) return null;
  if (Math.abs(m.meta - metaHoje) >= 1) return null; // today's plan doesn't follow the goal brain
  if (!(m.precisaDia > m.meta + 0.5)) return null;
  return { pede: m.precisaDia, sugere: m.meta };
}

export function MetaPedeSugere({ m, metaHoje }: { m: MetaDoDia | null; metaHoje: number }) {
  const r = metaPedeSugere(m, metaHoje);
  if (!r) return null;
  return (
    <p className="text-[12px] mt-2 leading-snug" style={{ color: "var(--orbis-fg-2)" }} data-testid="meta-pede-sugere">
      Sua meta do mês pede <b className="text-foreground">{brl0(r.pede)}/dia</b> · hoje a VANT sugere{" "}
      <b className="text-foreground">{brl0(r.sugere)}</b> (seu ritmo + 30%)
    </p>
  );
}
