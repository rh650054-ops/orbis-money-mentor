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

/** Sale saved (Rick, 29/12/2026: the cash-register sound of a video he sent). An ORIGINAL sound in
 *  that style, built only from the numbers below, never from the recording: a drawer that slides and
 *  clicks (three short bursts of inharmonic partials over a low knock), then one counter bell at
 *  0.17 s that rings out. 1.11 s, still shorter than the block-end sound. Much louder than the two
 *  notes it replaces (0.8 peak against 0.16), so it carries on the street. */
export const SOM_VENDA: readonly Parcial[] = [
  { f: 196, t: 0, d: 0.08, p: 0.26, onda: "triangle" },
  { f: 2870, t: 0, d: 0.055, p: 0.13 },
  { f: 4130, t: 0.0015, d: 0.053, p: 0.121 },
  { f: 5390, t: 0.003, d: 0.051, p: 0.112 },
  { f: 6710, t: 0.0045, d: 0.055, p: 0.103 },
  { f: 7930, t: 0, d: 0.053, p: 0.094 },
  { f: 9170, t: 0.0015, d: 0.051, p: 0.084 },
  { f: 3140, t: 0.07, d: 0.05, p: 0.12 },
  { f: 4560, t: 0.0715, d: 0.048, p: 0.112 },
  { f: 5950, t: 0.073, d: 0.046, p: 0.103 },
  { f: 7350, t: 0.0745, d: 0.05, p: 0.095 },
  { f: 8610, t: 0.07, d: 0.048, p: 0.086 },
  { f: 247, t: 0.13, d: 0.07, p: 0.2, onda: "triangle" },
  { f: 3620, t: 0.13, d: 0.05, p: 0.1 },
  { f: 5210, t: 0.1315, d: 0.048, p: 0.093 },
  { f: 6480, t: 0.133, d: 0.046, p: 0.086 },
  { f: 8240, t: 0.1345, d: 0.05, p: 0.079 },
  { f: 1244.51, t: 0.17, d: 0.94, p: 0.18 },
  { f: 1258, t: 0.17, d: 0.7, p: 0.07 },
  { f: 3285, t: 0.17, d: 0.9, p: 0.28 },
  { f: 3297, t: 0.17, d: 0.6, p: 0.1 },
  { f: 6010, t: 0.17, d: 0.62, p: 0.24 },
  { f: 9680, t: 0.17, d: 0.26, p: 0.08 },
  { f: 622.25, t: 0.17, d: 0.35, p: 0.07, onda: "triangle" },
];
/** Block over: three calm falling notes that settle, about 1.1 s. Nothing like the sale sound. */
export const SOM_FIM_DO_BLOCO: readonly Parcial[] = [
  { f: 783.99, t: 0, d: 0.5, p: 0.16, onda: "triangle" },
  { f: 659.25, t: 0.16, d: 0.5, p: 0.15, onda: "triangle" },
  { f: 523.25, t: 0.32, d: 0.8, p: 0.16, onda: "triangle" },
  { f: 1046.5, t: 0.32, d: 0.6, p: 0.05 },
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

/** Schedules the partials of a sound on an audio context. */
export function agendar(c: AudioContext, som: readonly Parcial[]): void {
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
}

function tocar(som: readonly Parcial[], agendarSom = agendar): void {
  if (!sonsLigados()) return;
  const c = contexto();
  if (!c) return;
  try {
    if (c.state !== "running") void c.resume().catch(() => { /* stays silent */ });
    agendarSom(c, som);
  } catch { /* a sound must never break a sale */ }
}

/** TEST ONLY (features/som-teste, preview links): plays another sale sound in place of SOM_VENDA.
 *  Null everywhere else. Goes away with that folder before production. */
let vendaDeTeste: ((c: AudioContext) => void) | null = null;
export function usarSomDeVendaDeTeste(f: ((c: AudioContext) => void) | null): void { vendaDeTeste = f; }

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
  tocar(SOM_VENDA, vendaDeTeste ?? agendar);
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
export function _zerar(): void { jaAvisadas.clear(); ctx = null; nativa = null; vendaDeTeste = null; }
