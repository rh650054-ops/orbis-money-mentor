import arquivo from "../assets/som-do-video.bin?url";
import { chaveDoLink } from "./chave";

/* The recording belongs to someone else and this repository is public, so only an AES-GCM
 * encrypted copy is here (12-byte IV + data). The key travels in the test link, never in the code. */
const deBase64Url = (t: string): Uint8Array<ArrayBuffer> => {
  const b = atob(t.replace(/-/g, "+").replace(/_/g, "/"));
  const saida = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) saida[i] = b.charCodeAt(i);
  return saida;
};

export async function abrir(cifrado: ArrayBuffer, chave: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", deBase64Url(chave), "AES-GCM", false, ["decrypt"]);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: cifrado.slice(0, 12) }, k, cifrado.slice(12));
}

/** Level that makes the recording as loud as the VANT sound (-15.7 against -18.2 LUFS), so the
 *  comparison is about the sound and not the volume. */
const VOLUME = 0.75;
let som: AudioBuffer | null = null;

/** Loads and decodes ahead of the tap. False: the link came without the key, or it failed. */
export async function carregarSomDoVideo(): Promise<boolean> {
  if (som) return true;
  const chave = chaveDoLink();
  if (!chave) return false;
  try {
    const r = await fetch(arquivo);
    if (!r.ok) return false;
    const mp3 = await abrir(await r.arrayBuffer(), chave);
    som = await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(mp3);
    return true;
  } catch { return false; }
}

export function tocarSomDoVideo(c: AudioContext): void {
  if (!som) return;
  const f = c.createBufferSource(), g = c.createGain();
  f.buffer = som;
  g.gain.value = VOLUME;
  f.connect(g); g.connect(c.destination);
  f.start(c.currentTime + 0.01);
}
