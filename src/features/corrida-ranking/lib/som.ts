/* One note per person passed: rising on the way up, falling on the way down, and a short chord at the
   end. Made on the phone (no audio file). Same on/off choice as the other sounds of the app. */
type Janela = { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
const CHAVE = "orbis_sounds_enabled";
let ctx: AudioContext | null = null;

export const somLigado = (): boolean => { try { return localStorage.getItem(CHAVE) !== "false"; } catch { return true; } };
export function ligarSom(on: boolean) { try { localStorage.setItem(CHAVE, String(on)); } catch { /* sem storage */ } }

/** Phones only let sound out after a tap: call this inside the tap that leads to the race. */
export function prepararSom() {
  try {
    const C = (window as unknown as Janela).AudioContext ?? (window as unknown as Janela).webkitAudioContext;
    if (!C) return;
    ctx = ctx ?? new C();
    if (ctx.state === "suspended") void ctx.resume();
  } catch { /* sem áudio neste aparelho */ }
}

function nota(freq: number, dura: number, volume: number, espera = 0, onda: OscillatorType = "triangle") {
  if (!ctx || !somLigado()) return;
  try {
    const t = ctx.currentTime + espera;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = onda; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dura + 0.03);
  } catch { /* sem áudio neste aparelho */ }
}

/** `parte` goes from 0 (start) to 1 (arrived). */
export function notaDaPassagem(parte: number, desce: boolean, ultimas: boolean) {
  nota(desce ? 480 - 270 * parte : 330 + 560 * parte, ultimas ? 0.2 : 0.07, ultimas ? 0.14 : 0.06);
}
export function acordeFinal(desce: boolean) {
  if (desce) ([[247, 0], [196, 0.16], [147, 0.34]] as const).forEach(([f, e]) => nota(f, 0.42, 0.13, e, "sine"));
  else ([[523, 0], [659, 0.09], [784, 0.18], [1047, 0.3]] as const).forEach(([f, e]) => nota(f, 0.4, 0.13, e));
}
