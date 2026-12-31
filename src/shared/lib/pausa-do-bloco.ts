/* Where the DEFCON comes back to when the app is opened after a block's hour ended (Rick, 31/12/2026:
   "eu quero ver o relatório, ele já está abrindo direto nos 5 minutos de pausa").
   The break starts when the seller leaves the block's report, never by itself. The server does not know
   that instant, so the phone keeps it: without it, reopening the app shows the report. */
export const DURACAO_BLOCO_S = 60 * 60;
export const DURACAO_PAUSA_S = 5 * 60;

const CHAVE = "vant_pausa_do_bloco";
interface Pausa { sessao: string; bloco: number; /** when the block started: a restarted day reuses session and block */ inicio: number; desde: number }

export function marcarPausa(p: Pausa): void {
  try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch { /* full storage: the report shows again, nothing is lost */ }
}

/** When the seller left the report of THIS block, or null if they have not. */
export function pausaDesde(sessao: string | null, bloco: number, inicio: number): number | null {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Pausa | null;
    return p && p.sessao === sessao && p.bloco === bloco && Math.abs(p.inicio - inicio) < 2000 && Number.isFinite(p.desde) ? p.desde : null;
  } catch { return null; }
}

export type Volta = { fase: "running"; restam: number } | { fase: "break"; desde: number; restam: number } | { fase: "block_report" };

/** Hour still running: the clock goes on. Hour over: the report, unless its break is going on right now. */
export function faseAoVoltar(sessao: string | null, bloco: number, inicio: number, agora = Date.now()): Volta {
  const passou = Math.floor((agora - inicio) / 1000);
  if (passou < DURACAO_BLOCO_S) return { fase: "running", restam: DURACAO_BLOCO_S - passou };
  const desde = pausaDesde(sessao, bloco, inicio);
  const restam = desde === null ? 0 : DURACAO_PAUSA_S - Math.floor((agora - desde) / 1000);
  return desde !== null && restam > 0 ? { fase: "break", desde, restam: Math.min(restam, DURACAO_PAUSA_S) } : { fase: "block_report" };
}
