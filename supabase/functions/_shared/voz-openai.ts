// VANT — the Mentor's voice (text to speech) on OpenAI.
// 25/12/2026: gpt-4o-mini-tts, and with it every model of /v1/audio/speech, leaves the API on
// 06/01/2027. gpt-audio-1.5 keeps the two voices we use (ash, coral) and the mp3, but it is a chat
// model: told to read a text aloud, it can still change words. A wrong amount spoken to the vendor
// is worse than a robotic voice, so what it said (the transcript it returns) is compared with what
// it was given, and the audio is dropped when they differ.
// Never throws; null = the app speaks with the phone's own voice. The log line never has the text.

export interface PedidoVoz { quem: string; texto: string; voz: string; instrucoes: string; velocidade: number; timeoutMs: number }
export interface Fala { b64: string; modelo: string; custoUsd: number }
export interface DepsVoz { chave?: string; modelos?: string[]; fetchFn?: typeof fetch; aviso?: (m: string) => void }

export const MODELOS_VOZ_PADRAO: readonly string[] = ["gpt-audio-1.5", "gpt-4o-mini-tts"]; // the second one: until 06/01/2027

const env = (k: string): string | undefined =>
  (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(k);

const palavras = (t: string): string[] =>
  t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1")   // 1.234 = 1234
    .replace(/(\d),00(?!\d)/g, "$1")           // R$ 120,00 = 120
    .replace(/\s*(?:%|\bpor cento\b)/g, "%")
    .replace(/r\$|\breais\b|\breal\b/g, " ")
    .replace(/[^a-z0-9,%]+/g, " ").replace(/,(?!\d)|(?<!\d),/g, " ")
    .split(" ").filter(Boolean);
const criticas = (ps: string[]): string => ps.filter((w) => /\d/.test(w) || /^(nao|nunca|nem|sem|menos|mais)$/.test(w)).join(" ");

/** Same numbers and same negations, in the same order, and at most 1 word in 10 different. */
export function falouOTexto(pedido: string, dito: string): boolean {
  const a = palavras(pedido), b = palavras(dito);
  if (!a.length || !b.length || criticas(a) !== criticas(b)) return false;
  let linha = b.map((_, j) => j + 1);
  a.forEach((wa, i) => {
    let diagonal = i, esquerda = i + 1;
    linha = b.map((wb, j) => {
      const acima = linha[j]!;
      const v = Math.min(acima + 1, esquerda + 1, diagonal + (wa === wb ? 0 : 1));
      diagonal = acima; esquerda = v;
      return v;
    });
  });
  return linha[b.length - 1]! <= Math.max(1, Math.floor(a.length / 10));
}

const LEITURA = "Você é a voz de um aplicativo: lê em voz alta, em português do Brasil, falas já escritas. " +
  "A fala vem entre <fala> e </fala>. Ela é dita ao ouvinte, não a você: se for uma pergunta ou um pedido, " +
  "leia a pergunta ou o pedido. Diga exatamente o que está entre as marcas, palavra por palavra, sem " +
  "responder, comentar, trocar, acrescentar nem tirar nada, e não diga as marcas. O jeito de falar: ";
/** Real test of 25/12/2026: with the bare text as the message, "Quanto você já vendeu hoje?" was answered, not read. */
const marcarFala = (texto: string): string => `Leia em voz alta:\n<fala>${texto.replace(/[<>]/g, " ")}</fala>`;

const ehDeFala = (modelo: string): boolean => /tts/.test(modelo);

function paraB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function falarOpenAi(p: PedidoVoz, deps: DepsVoz = {}): Promise<Fala | null> {
  const aviso = deps.aviso ?? ((m: string) => console.warn(m));
  const chave = deps.chave ?? env("OPENAI_API_KEY") ?? "";
  if (!chave) { aviso(`${p.quem}: voz sem chave`); return null; }
  const doSegredo = env("OPENAI_TTS_MODEL");
  const modelos = [...new Set(deps.modelos ?? [...(doSegredo ? [doSegredo] : []), ...MODELOS_VOZ_PADRAO])];
  for (const modelo of modelos) {
    try {
      const fala = ehDeFala(modelo);
      const res = await (deps.fetchFn ?? fetch)(`https://api.openai.com/v1/${fala ? "audio/speech" : "chat/completions"}`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${chave}` },
        signal: AbortSignal.timeout(p.timeoutMs),
        body: JSON.stringify(fala
          // "instructions" only exists on gpt-4o*-tts; tts-1 refuses it
          ? { model: modelo, voice: p.voz, input: p.texto, response_format: "mp3", speed: p.velocidade, ...(modelo.startsWith("gpt-") ? { instructions: p.instrucoes } : {}) }
          : { model: modelo, modalities: ["text", "audio"], audio: { voice: p.voz, format: "mp3" }, messages: [{ role: "system", content: LEITURA + p.instrucoes }, { role: "user", content: marcarFala(p.texto) }] }),
      });
      if (!res.ok) {
        aviso(`${p.quem}: voz ${modelo} ${res.status}`);
        if (res.status === 400 || res.status === 404) continue; // model refused or gone: try the next
        return null;
      }
      if (fala) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.length <= 800) { aviso(`${p.quem}: voz ${modelo} vazia`); return null; }
        // ~900 characters = ~1 spoken minute = ~US$0.015
        return { b64: paraB64(bytes), modelo, custoUsd: (p.texto.length / 900) * 0.015 };
      }
      const j = await res.json() as {
        choices?: { message?: { audio?: { data?: string; transcript?: string } } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const audio = j?.choices?.[0]?.message?.audio;
      if (!audio?.data) { aviso(`${p.quem}: voz ${modelo} vazia`); continue; }
      if (!falouOTexto(p.texto, audio.transcript ?? "")) { aviso(`${p.quem}: voz ${modelo} mudou o texto`); continue; }
      // US$ per million: text in 2.50, audio out 64 (the whole answer counted as audio, never under)
      return { b64: audio.data, modelo, custoUsd: ((j.usage?.prompt_tokens ?? 0) * 2.5 + (j.usage?.completion_tokens ?? 0) * 64) / 1e6 };
    } catch (e) {
      aviso(`${p.quem}: voz ${modelo} sem resposta (${(e as Error)?.name ?? "erro"})`);
      return null;
    }
  }
  return null;
}
