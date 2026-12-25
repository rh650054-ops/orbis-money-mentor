/* The OpenAI models of the edge functions, against the shutdown calendar of 2026/2027
   (developers.openai.com/api/docs/deprecations, read on 25/12/2026). A fake OpenAI answers 404 for
   whatever is already off on the given day: every feature must still have a model that answers. */
import { describe, expect, it, vi, afterEach } from "vitest";
import { MODELOS_OPENAI_PADRAO, MODELOS_OUVIR_PADRAO, pedirOpenAi, transcreverOpenAi } from "../../../supabase/functions/_shared/ia-openai";
import { falarOpenAi, falouOTexto, MODELOS_VOZ_PADRAO } from "../../../supabase/functions/_shared/voz-openai";
import { custoDaImagem, modelosDeImagem } from "../../../supabase/functions/_shared/imagem-openai";

const SAI_EM: Record<string, string> = {
  "gpt-image-1": "2026-10-23", "gpt-image-1-mini": "2026-12-01", "gpt-image-1.5": "2026-12-01",
  "tts-1": "2027-01-06", "gpt-4o-mini-tts": "2027-01-06",
  "gpt-4.1-mini": "2027-01-14", "gpt-4o-mini": "2027-01-14",
  "gpt-image-2": "2027-02-10", "whisper-1": "2027-02-26", "gpt-4o-mini-transcribe": "2027-02-26",
};
const noAr = (m: string, dia: string) => !SAI_EM[m] || dia < SAI_EM[m]!;
const resposta = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo, arrayBuffer: async () => new ArrayBuffer(2000) }) as unknown as Response;
const mudo = () => {};

/** OpenAI on a given day. `muda` = the voice model says something else. */
function openaiNoDia(dia: string, usados: string[], muda = false) {
  return (async (_url: string, init: RequestInit) => {
    const b = init.body instanceof FormData ? { model: String(init.body.get("model")) } : JSON.parse(String(init.body));
    usados.push(b.model);
    if (!noAr(b.model, dia)) return resposta({ error: { code: "model_not_found" } }, 404);
    if (b.modalities) return resposta({ choices: [{ message: { audio: { data: "QUJD", transcript: muda ? "Oi! Como posso ajudar?" : String(b.messages[1].content).replace(/^[\s\S]*<fala>|<\/fala>$/g, "") } } }], usage: { prompt_tokens: 200, completion_tokens: 300 } });
    return resposta({ text: "vendi vinte", choices: [{ message: { content: "ok" } }] });
  }) as unknown as typeof fetch;
}
const voz = { quem: "t", texto: "Você vendeu R$ 120 hoje. Faltam 30 pra meta.", voz: "ash", instrucoes: "Fale normal.", velocidade: 1.08, timeoutMs: 1000 };
const DIAS = ["2026-12-25", "2027-01-06", "2027-01-14", "2027-02-10", "2027-02-26", "2027-06-01"];

afterEach(() => vi.unstubAllGlobals());

describe("depois de cada desligamento, cada função da VANT ainda tem um modelo que responde", () => {
  it.each(DIAS)("%s", async (dia) => {
    const u: string[] = []; const deps = { chave: "k", aviso: mudo, fetchFn: openaiNoDia(dia, u) };
    expect(await pedirOpenAi({ quem: "t", user: "U", maxTokens: 120, timeoutMs: 1000, temperature: 0.9 }, deps)).toBe("ok");
    expect(await transcreverOpenAi({ quem: "t", audio: new Uint8Array([1]), mime: "audio/webm", timeoutMs: 1000 }, deps)).toBe("vendi vinte");
    expect((await falarOpenAi(voz, deps))?.b64).toBe("QUJD");
    for (const chave of [1, 2, 3, 4, 5]) expect(modelosDeImagem(chave).some((m) => noAr(m, dia)), `imagem ${chave}`).toBe(true);
  });
  it("o primeiro da fila nunca é um modelo com data pra sair (menos a arte, que só muda quando o Rick aprovar)", () => {
    for (const fila of [MODELOS_OPENAI_PADRAO, MODELOS_OUVIR_PADRAO, MODELOS_VOZ_PADRAO]) expect(SAI_EM[fila[0]!]).toBeUndefined();
    expect(modelosDeImagem(3)[0]).toBe("gpt-image-2");
  });
});

describe("ouvir: o idioma vai no campo que cada modelo aceita, nunca nos dois", () => {
  it.each([["gpt-transcribe", "languages[]", "language"], ["gpt-4o-mini-transcribe", "language", "languages[]"]])("%s", async (modelo, vai, naoVai) => {
    let fd = new FormData();
    const fetchFn = (async (_u: string, i: RequestInit) => { fd = i.body as FormData; return resposta({ text: "oi" }); }) as unknown as typeof fetch;
    await transcreverOpenAi({ quem: "t", audio: new Uint8Array([1]), mime: "audio/mp4", timeoutMs: 1000 }, { chave: "k", modelos: [modelo], fetchFn });
    expect(fd.get(vai)).toBe("pt");
    expect(fd.has(naoVai)).toBe(false);
  });
});

describe("falar: a voz não pode dizer outra coisa ao vendedor", () => {
  it.each([
    ["Você vendeu R$ 1.234,00 hoje.", "Você vendeu 1234 reais hoje"],
    ["Tá com margem de 35%, bora!", "Está com margem de 35 por cento, bora"],
    ["Faltam 30 pra meta. Bora pra rua?", "Faltam 30 pra meta. Bora pra rua?"],
  ])("aceita: %s", (a, b) => expect(falouOTexto(a, b)).toBe(true));
  it.each([
    ["Você vendeu R$ 120 hoje.", "Você vendeu R$ 130 hoje."],
    ["Não compre mais estoque agora.", "Compre mais estoque agora."],
    ["Quanto você vendeu hoje?", "Oi! Vendi bastante hoje, e você?"],
    ["Você vendeu R$ 120 hoje.", ""],
  ])("recusa: %s", (a, b) => expect(falouOTexto(a, b)).toBe(false));

  it("mudou o texto: usa a voz antiga enquanto existe; depois disso, null (o app fala com a voz do aparelho)", async () => {
    const antes: string[] = []; const depois: string[] = [];
    expect((await falarOpenAi(voz, { chave: "k", aviso: mudo, fetchFn: openaiNoDia("2026-12-26", antes, true) }))?.modelo).toBe("gpt-4o-mini-tts");
    expect(await falarOpenAi(voz, { chave: "k", aviso: mudo, fetchFn: openaiNoDia("2027-01-07", depois, true) })).toBeNull();
    expect(antes).toEqual(["gpt-audio-1.5", "gpt-4o-mini-tts"]);
  });
  it("pede mp3, com a mesma voz, e registra o custo pelo uso real", async () => {
    const corpos: Record<string, unknown>[] = [];
    const base = openaiNoDia("2027-01-07", []);
    const fetchFn = (async (u: string, i: RequestInit) => { corpos.push(JSON.parse(String(i.body))); return base(u, i); }) as unknown as typeof fetch;
    const r = await falarOpenAi(voz, { chave: "k", aviso: mudo, fetchFn });
    expect(corpos[0]).toMatchObject({ model: "gpt-audio-1.5", modalities: ["text", "audio"], audio: { voice: "ash", format: "mp3" } });
    // the text goes between marks: sent bare, the real model answered a question instead of reading it
    expect((corpos[0]?.messages as { content: string }[])[1]?.content).toBe(`Leia em voz alta:\n<fala>${voz.texto}</fala>`);
    expect(r?.custoUsd).toBeCloseTo((200 * 2.5 + 300 * 64) / 1e6, 8);
  });
  it("sem chave, erro ou queda: null, nunca lança, e o aviso não tem o texto nem a chave", async () => {
    const avisos: string[] = []; const aviso = (m: string) => avisos.push(m);
    expect(await falarOpenAi(voz, { chave: "", aviso })).toBeNull();
    expect(await falarOpenAi(voz, { chave: "k-secreta", aviso, fetchFn: (async () => resposta({}, 500)) as unknown as typeof fetch })).toBeNull();
    expect(await falarOpenAi(voz, { chave: "k-secreta", aviso, fetchFn: (async () => { throw new Error("k-secreta 120"); }) as unknown as typeof fetch })).toBeNull();
    expect(avisos).toHaveLength(3);
    expect(avisos.join(" ")).not.toMatch(/secreta|120|meta/);
  });
});

describe("arte do Estúdio", () => {
  it("com a chave de hoje (3) nada muda; as chaves dos modelos mortos caem no 2.6", () => {
    expect(modelosDeImagem(3)).toEqual(["gpt-image-2", "gpt-image-2.6-sunburst"]);
    expect(modelosDeImagem(1)).toEqual(["gpt-image-2.6-sunburst", "gpt-image-2"]);
    expect(modelosDeImagem(5)).toEqual(["gpt-image-2.6-flare", "gpt-image-2.6-sunburst", "gpt-image-2"]);
  });
  it("custo: a tabela de hoje no gpt-image-2, o uso real no 2.6", () => {
    expect(custoDaImagem("gpt-image-2", "high", { output_tokens: 9 })).toBe(0.25);
    expect(custoDaImagem("gpt-image-2", "low")).toBe(0.017);
    expect(custoDaImagem("gpt-image-2.6-sunburst", "high", { input_tokens: 1500, output_tokens: 1400, input_tokens_details: { text_tokens: 500, image_tokens: 1000 } })).toBeCloseTo(0.0525, 6);
    expect(custoDaImagem("gpt-image-2.6-sunburst", "high")).toBe(0.041);
  });
});
