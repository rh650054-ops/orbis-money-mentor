/* The strip in the Foco: my own sale enters at once; the others arrive on the next read (up to 1 minute). */
import type { LinhaRanking } from "../types";

/** adds what I sold since the last read and puts the list in order again */
export function somarMinhaVenda(r: LinhaRanking[], extra: number): LinhaRanking[] {
  if (extra === 0) return r;
  return r.map((c) => (c.meu ? { ...c, total: Math.max(0, c.total + extra), hoje: Math.max(0, c.hoje + extra) } : c))
    .sort((a, b) => b.total - a.total || a.posicao - b.posicao)
    .map((c, i) => ({ ...c, posicao: i + 1 }));
}
