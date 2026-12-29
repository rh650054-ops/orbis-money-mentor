/* Sale and block-end feedback (Rick, 09/12/2026): a short original sound and a light haptic when a
 * sale is SAVED, a different sound and a stronger haptic when a DEFCON block ends.
 *
 * Rules:
 *  - a sale is announced only after it is safely kept (server or the phone's persistent queue): the
 *    callers invoke vendaSalva() after that write, never before, and never from the sync code;
 *  - one announcement per sale id and per block (the sync delivering it later is not a new sale);
 *  - the sale sound is a short recording kept inside the app's code (som-de-venda-dados.ts, 29/12); the
 *    block-end sound is synthesised here. Both go through Web Audio, which on the iPhone follows the
 *    silent switch and mixes with whatever the vendor is listening to;
 *  - "Sons" and "Vibração" in Configurações turn each one off (read at call time, so the choice
 *    holds after the app restarts without opening that screen);
 *  - the iPhone has no navigator.vibrate: its haptics come from the native side, plugged in by
 *    VANT Quick (usarVibracaoNativa). The phone's own "System Haptics" setting still rules there. */
import { plataforma } from "./platform";
import { SOM_DE_VENDA_MP3 } from "./som-de-venda-dados";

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

/** Block over: three calm falling notes that settle, about 1.1 s. Nothing like the sale sound. */
export const SOM_FIM_DO_BLOCO: readonly Parcial[] = [
  { f: 783.99, t: 0, d: 0.5, p: 0.16, onda: "triangle" },
  { f: 659.25, t: 0.16, d: 0.5, p: 0.15, onda: "triangle" },
  { f: 523.25, t: 0.32, d: 0.8, p: 0.16, onda: "triangle" },
  { f: 1046.5, t: 0.32, d: 0.6, p: 0.05 },
];
export const duracao = (som: readonly Parcial[]): number => Math.max(...som.map((x) => x.t + x.d));

let ctx: AudioContext | null = null;
let venda: Promise<AudioBuffer | null> | null = null;
function contexto(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try { ctx ??= new AC(); } catch { return null; }
  return ctx;
}

/** The sale sound, decoded once. The callback form also works on older iPhones, whose
 *  decodeAudioData returns no promise. A failure is not kept: the next sale tries again. */
function somDaVenda(c: AudioContext): Promise<AudioBuffer | null> {
  venda ??= new Promise<AudioBuffer>((ok, erro) => {
    const bytes = Uint8Array.from(atob(SOM_DE_VENDA_MP3), (x) => x.charCodeAt(0));
    void c.decodeAudioData(bytes.buffer, ok, erro)?.catch(erro);
  }).catch(() => { venda = null; return null; });
  return venda;
}

/** Call INSIDE the tap, before any await: the iPhone only lets audio start from a user gesture.
 *  The sound itself plays later, when the sale is saved. */
export function preparar(): void {
  if (!sonsLigados()) return;
  const c = contexto();
  if (!c) return;
  if (c.state !== "running") void c.resume().catch(() => { /* stays silent */ });
  void somDaVenda(c); // ready before the sale is saved
}

async function tocarVenda(): Promise<void> {
  if (!sonsLigados()) return;
  const c = contexto();
  if (!c) return;
  try {
    if (c.state !== "running") void c.resume().catch(() => { /* stays silent */ });
    const som = await somDaVenda(c);
    if (!som) return;
    const f = c.createBufferSource();
    f.buffer = som;
    f.connect(c.destination);
    f.start();
  } catch { /* a sound must never break a sale */ }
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
  void tocarVenda();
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
export function _zerar(): void { jaAvisadas.clear(); ctx = null; venda = null; nativa = null; }
