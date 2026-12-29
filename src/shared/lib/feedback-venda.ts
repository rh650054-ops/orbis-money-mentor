/* Sale and block-end feedback (Rick, 09/12/2026): a short original sound and a light haptic when a
 * sale is SAVED, a different sound and a stronger haptic when a DEFCON block ends.
 *
 * Rules:
 *  - a sale is announced only after it is safely kept (server or the phone's persistent queue): the
 *    callers invoke vendaSalva() after that write, never before, and never from the sync code;
 *  - one announcement per sale id and per block (the sync delivering it later is not a new sale);
 *  - both sounds are synthesised here (Web Audio): no file, no third-party audio. Web Audio on the
 *    iPhone follows the silent switch and mixes with whatever the vendor is listening to;
 *  - "Sons" and "Vibração" in Configurações turn each one off (read at call time, so the choice
 *    holds after the app restarts without opening that screen);
 *  - the iPhone has no navigator.vibrate: its haptics come from the native side, plugged in by
 *    VANT Quick (usarVibracaoNativa). The phone's own "System Haptics" setting still rules there. */
import { plataforma } from "./platform";

export const CHAVE_SONS = "orbis_sounds_enabled";
export const CHAVE_VIBRACAO = "vant_vibracao_ativa";

const ligado = (chave: string): boolean => {
  try { return localStorage.getItem(chave) !== "false"; } catch { return true; }
};
export const sonsLigados = (): boolean => ligado(CHAVE_SONS);
export const vibracaoLigada = (): boolean => ligado(CHAVE_VIBRACAO);
/** Fired when "Sons" or "Vibração" change: VANT Quick passes the choice to the iPhone's native
 *  side (the lock screen sale sound and the block-end notification follow it too). */
export const EVENTO_PREFERENCIAS = "vant:feedback-preferencias";
export function avisarPreferencias(): void {
  try { window.dispatchEvent(new Event(EVENTO_PREFERENCIAS)); } catch { /* no window */ }
}
export function definirVibracao(ativa: boolean): void {
  try { localStorage.setItem(CHAVE_VIBRACAO, String(ativa)); } catch { /* private mode */ }
  avisarPreferencias();
}

/** One partial of a sound: frequency (Hz), start (s), length (s), peak gain, wave. */
export interface Parcial { f: number; t: number; d: number; p: number; onda?: OscillatorType }

/** Sale saved: two quick rising notes with a faint shimmer, 0.4 s. */
export const SOM_VENDA: readonly Parcial[] = [
  { f: 1174.66, t: 0, d: 0.16, p: 0.16 },
  { f: 1760, t: 0.07, d: 0.33, p: 0.14 },
  { f: 3520, t: 0.07, d: 0.18, p: 0.03 },
];
/** Block over: three calm falling notes that settle, about 1.1 s. Nothing like the sale sound. */
export const SOM_FIM_DO_BLOCO: readonly Parcial[] = [
  { f: 783.99, t: 0, d: 0.5, p: 0.16, onda: "triangle" },
  { f: 659.25, t: 0.16, d: 0.5, p: 0.15, onda: "triangle" },
  { f: 523.25, t: 0.32, d: 0.8, p: 0.16, onda: "triangle" },
  { f: 1046.5, t: 0.32, d: 0.6, p: 0.05 },
];
/** Pix of a sale landed in the bank (TEST). Rick 25/12/2026: "som de notificação das vendas que
 *  caiu no banco igual hotmart". Original cash-register "cha-ching" (inspired by, not copied from,
 *  any app's sound): a short low drawer knock with a click, then a bright ringing chime of
 *  inharmonic partials that rings out, about 1 s. Nothing like the sale sound. */
export const SOM_VENDA_APROVADA: readonly Parcial[] = [
  { f: 196, t: 0, d: 0.07, p: 0.12, onda: "triangle" },
  { f: 1318.51, t: 0, d: 0.035, p: 0.035, onda: "square" },
  { f: 2637.02, t: 0.09, d: 0.9, p: 0.13 },
  { f: 3951.07, t: 0.09, d: 0.7, p: 0.06 },
  { f: 5919.91, t: 0.09, d: 0.45, p: 0.03 },
  { f: 3135.96, t: 0.17, d: 0.8, p: 0.08 },
  { f: 4698.63, t: 0.17, d: 0.5, p: 0.03 },
];
export const duracao = (som: readonly Parcial[]): number => Math.max(...som.map((x) => x.t + x.d));

let ctx: AudioContext | null = null;
function contexto(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try { ctx ??= new AC(); } catch { return null; }
  return ctx;
}

/** Call INSIDE the tap, before any await: the iPhone only lets audio start from a user gesture.
 *  The sound itself plays later, when the sale is saved. */
export function preparar(): void {
  if (!sonsLigados()) return;
  const c = contexto();
  if (c && c.state !== "running") void c.resume().catch(() => { /* stays silent */ });
}

function tocar(som: readonly Parcial[]): void {
  if (!sonsLigados()) return;
  const c = contexto();
  if (!c) return;
  try {
    if (c.state !== "running") void c.resume().catch(() => { /* stays silent */ });
    const agora = c.currentTime + 0.01;
    for (const x of som) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = x.onda ?? "sine";
      o.frequency.value = x.f;
      g.gain.setValueAtTime(0.0001, agora + x.t);
      g.gain.exponentialRampToValueAtTime(x.p, agora + x.t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, agora + x.t + x.d);
      o.connect(g); g.connect(c.destination);
      o.start(agora + x.t); o.stop(agora + x.t + x.d + 0.02);
    }
  } catch { /* a sound must never break a sale */ }
}

export type Toque = "venda" | "bloco";
let nativa: ((t: Toque) => void) | null = null;
/** The iPhone's haptics (VANT Quick's native bridge). */
export function usarVibracaoNativa(f: ((t: Toque) => void) | null): void { nativa = f; }

function vibrar(t: Toque): void {
  if (!vibracaoLigada()) return;
  try {
    if (nativa) { nativa(t); return; }
    navigator.vibrate?.(t === "venda" ? 18 : [60, 80, 120]);
  } catch { /* not supported */ }
}

const LIMITE = 300;
const jaAvisadas = new Set<string>();
function primeiraVez(chave: string): boolean {
  if (jaAvisadas.has(chave)) return false;
  jaAvisadas.add(chave);
  if (jaAvisadas.size > LIMITE) jaAvisadas.delete(jaAvisadas.values().next().value as string);
  return true;
}

/** The sale is saved (server or persistent queue). Returns false when this id was already announced. */
export function vendaSalva(id?: string | null): boolean {
  if (id && !primeiraVez(`venda:${id}`)) return false;
  tocar(SOM_VENDA);
  vibrar("venda");
  return true;
}

/** A sale's Pix landed in the bank (TEST). One "venda caiu" sound per sale id. */
export function vendaAprovada(id: string): boolean {
  if (!primeiraVez(`aprovada:${id}`)) return false;
  tocar(SOM_VENDA_APROVADA);
  vibrar("venda");
  return true;
}

/** The app notices the end of a block within a second when it is on screen. Later than this on the
 *  iPhone means the block ended while the app was away, and the scheduled notification already
 *  played the block's sound: coming back, only the haptic goes with the block report. */
export const ATRASO_MAXIMO_MS = 5_000;

/** A block reached its end. `chave` identifies the block (session + index): announced once.
 *  Returns false when this block was already announced. */
export function blocoEncerrado(o: { chave: string; fimMs?: number | null; agoraMs?: number }): boolean {
  if (!primeiraVez(`bloco:${o.chave}`)) return false;
  const atraso = typeof o.fimMs === "number" ? (o.agoraMs ?? Date.now()) - o.fimMs : 0;
  if (!(plataforma() === "ios" && atraso > ATRASO_MAXIMO_MS)) tocar(SOM_FIM_DO_BLOCO);
  vibrar("bloco");
  return true;
}

/** Tests only. */
export function _zerar(): void { jaAvisadas.clear(); ctx = null; nativa = null; }
