/* Plays one piece of the Mentor's voice and ALWAYS comes back (Rick, 25/12/2026).
   On the iPhone, opening the microphone or a system interruption pauses the audio: neither
   "ended" nor "error" fires, whoever waited for them waited forever and the voice screen stayed
   on "RESPONDENDO", deaf to the next question. So a pause before the end and an audio that stops
   advancing also count as finished. true = played to the end. */
export type FimDaFala = "terminou" | "interrompida" | "falhou";

const SEM_AVANCAR_MS = 5000;

export function tocarAteOFim(a: HTMLAudioElement, src: string, semAvancarMs = SEM_AVANCAR_MS): Promise<FimDaFala> {
  return new Promise((resolve) => {
    let posicao = -1;
    let tocou = false;
    let vigia: ReturnType<typeof setInterval> | null = null;
    const fim = (r: FimDaFala) => {
      if (vigia) clearInterval(vigia);
      vigia = null;
      a.onended = a.onerror = a.onpause = a.onplaying = null;
      resolve(r);
    };
    a.onended = () => fim("terminou");
    a.onerror = () => fim("falhou");
    a.onplaying = () => { tocou = true; };
    a.onpause = () => { if (!a.ended && tocou) fim("interrompida"); };
    a.src = src;
    vigia = setInterval(() => {
      if (a.currentTime === posicao) fim(tocou ? "interrompida" : "falhou");
      posicao = a.currentTime;
    }, semAvancarMs);
    a.play().then(undefined, () => fim("falhou"));
  });
}
