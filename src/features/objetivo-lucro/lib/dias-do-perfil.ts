/* 08/12 (Rick): "Eu vou trabalhar todos os dias da semana menos domingo". A seller with little
   history got a mission of 3–6 work days in a month, because the suggestion came from how often
   he sold in the last 60 days. With little history the mission now starts from the weekdays he
   set in his planning (profiles.working_days); he can still tap any day to change it. */

/** Below this many days sold, his sales frequency says little about how often he will work. */
export const POUCO_HISTORICO = 14;

const DOW: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Every day of the mission fixed as work / day off by his planning weekdays; empty when unknown. */
export function diasDoPerfil(inicio: Date, dias: number, workingDays: readonly string[] | null | undefined): Map<string, boolean> {
  const semana = new Set((workingDays ?? []).map((w) => DOW[w.trim().toLowerCase()]).filter((n): n is number => n !== undefined));
  const fixos = new Map<string, boolean>();
  if (semana.size === 0) return fixos;
  const n = Math.max(1, Math.min(90, Math.round(dias)));
  for (let i = 0; i < n; i++) {
    const d = new Date(inicio); d.setDate(d.getDate() + i);
    fixos.set(ymd(d), semana.has(d.getDay()));
  }
  return fixos;
}
