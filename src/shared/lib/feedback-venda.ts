/* Sale and block-end feedback (Rick, 09/12/2026): a short original sound and a light haptic when a
 * sale is SAVED, a different sound and a stronger haptic when a DEFCON block ends.
 *
 * Rules:
 *  - a sale is announced only after it is safely kept (server or the phone's persistent queue): the
 *    callers invoke vendaSalva() after that write, never before, and never from the sync code;
 *  - one announcement per sale id and per block (the sync delivering it later is not a new sale);
 *  - the sale sound (10/12) is the file Rick chose ("dinheiro caindo na conta", supplied by him for
 *    the VANT): public/sons/vant-venda.mp3 in the app, ios/App/App/vant-venda.wav on the lock screen,
 *    both trimmed and made loud. Until the file is loaded (or if it cannot be), an original
 *    synthesised version plays instead, so a sale is never silent. The block-end sound is synthesised.
 *    Web Audio on the iPhone follows the silent switch and mixes with whatever the vendor is listening to;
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

/** Sale saved (10/12, Rick: "dinheiro caindo na conta"): an ORIGINAL sound in that style, built from
 *  the numbers below — two coin drops into the account. Each drop is a short metallic clink (a dense
 *  burst of inharmonic partials and a low "thump") followed by a bright ring (strike ×2.32 and ×3.6,
 *  so it rings like a coin, not a melody); the second drop is bigger, a small rattle closes it. 0.86 s.
 *  Loud on purpose (Rick, 10/12: "tem que ser alto"): twice the level of the other sounds. */
export const SOM_VENDA: readonly Parcial[] = [
  { f: 620, t: 0, d: 0.06, p: 0.14, onda: "triangle" },
  { f: 3310, t: 0, d: 0.035, p: 0.07 },
  { f: 4470, t: 0.003, d: 0.03, p: 0.06 },
  { f: 5870, t: 0.005, d: 0.03, p: 0.05 },
  { f: 7420, t: 0.002, d: 0.025, p: 0.04 },
  { f: 8890, t: 0.006, d: 0.02, p: 0.03 },
  { f: 2349.32, t: 0.01, d: 0.38, p: 0.2 },
  { f: 5450.42, t: 0.01, d: 0.22, p: 0.07 },
  { f: 8457.55, t: 0.01, d: 0.12, p: 0.03 },
  { f: 740, t: 0.3, d: 0.07, p: 0.18, onda: "triangle" },
  { f: 3520, t: 0.3, d: 0.035, p: 0.09 },
  { f: 4690, t: 0.303, d: 0.03, p: 0.08 },
  { f: 6130, t: 0.305, d: 0.03, p: 0.06 },
  { f: 7860, t: 0.302, d: 0.025, p: 0.05 },
  { f: 9310, t: 0.306, d: 0.02, p: 0.036 },
  { f: 2793.83, t: 0.31, d: 0.55, p: 0.26 },
  { f: 6481.69, t: 0.31, d: 0.32, p: 0.09 },
  { f: 10057.79, t: 0.31, d: 0.16, p: 0.036 },
  { f: 4186.01, t: 0.4, d: 0.05, p: 0.06 },
  { f: 5274.04, t: 0.43, d: 0.04, p: 0.04 },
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
  if (c) carregarVenda(c);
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

/** The sale sound file (10/12): decoded once, played at full level. */
export const ARQUIVO_VENDA = "/sons/vant-venda.mp3";
let somVenda: AudioBuffer | null = null;
let carregandoVenda: Promise<void> | null = null;
function carregarVenda(c: AudioContext): void {
  if (somVenda || carregandoVenda || typeof fetch !== "function") return;
  carregandoVenda = fetch(ARQUIVO_VENDA)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => c.decodeAudioData(b))
    .then((buf) => { somVenda = buf; })
    .catch(() => { carregandoVenda = null; /* tried again at the next sale; the synthesised one plays meanwhile */ });
}

function tocarVenda(): void {
  if (!sonsLigados()) return;
  const c = contexto();
  if (!c) return;
  if (!somVenda) { carregarVenda(c); tocar(SOM_VENDA); return; }
  try {
    if (c.state !== "running") void c.resume().catch(() => { /* stays silent */ });
    const fonte = c.createBufferSource();
    fonte.buffer = somVenda;
    fonte.connect(c.destination);
    fonte.start(c.currentTime + 0.01);
  } catch { tocar(SOM_VENDA); }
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
  tocarVenda();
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
export function _zerar(): void { jaAvisadas.clear(); ctx = null; nativa = null; somVenda = null; carregandoVenda = null; }
