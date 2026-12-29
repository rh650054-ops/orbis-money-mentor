import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

const plat = vi.hoisted(() => ({ atual: "web" as "web" | "ios" | "android" }));
vi.mock("./platform", () => ({ plataforma: () => plat.atual }));
import {
  CHAVE_SONS, SOM_FIM_DO_BLOCO, _zerar, blocoEncerrado, definirVibracao, preparar, usarVibracaoNativa, vendaSalva,
} from "./feedback-venda";

/** A fake AudioContext that records every oscillator started and every recording played. */
function audioFalso() {
  const notas: number[] = [];
  const vendas: unknown[] = [];
  const decodificados: ArrayBuffer[] = [];
  const estado = { state: "suspended" as string, resumes: 0 };
  class AC {
    currentTime = 0;
    destination = {};
    get state() { return estado.state; }
    resume() { estado.resumes += 1; estado.state = "running"; return Promise.resolve(); }
    createOscillator() { const o = { type: "sine", frequency: { value: 0 }, connect() {}, start() { notas.push(o.frequency.value); }, stop() {} }; return o; }
    decodeAudioData(b: ArrayBuffer, ok: (x: unknown) => void) { decodificados.push(b); ok({ som: "venda" }); return Promise.resolve({ som: "venda" }); }
    createBufferSource() { const f = { buffer: null as unknown, connect() {}, start() { vendas.push(f.buffer); } }; return f; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  }
  (window as unknown as { AudioContext: unknown }).AudioContext = AC;
  return { notas, vendas, decodificados, estado };
}

/** The recording starts right after it is decoded: let the pending promises run. */
const tocou = () => new Promise((r) => { setTimeout(r, 0); });

describe("feedback da venda e do fim do bloco", () => {
  let vibrou: unknown[];
  beforeEach(() => {
    _zerar(); localStorage.clear(); plat.atual = "web"; vibrou = [];
    (navigator as unknown as { vibrate: (p: unknown) => boolean }).vibrate = (p) => { vibrou.push(p); return true; };
  });

  it("os dados do som da venda são um MP3 inteiro e curto", async () => {
    const a = audioFalso();
    vendaSalva("v1");
    await tocou();
    const b = new Uint8Array(a.decodificados[0] ?? new ArrayBuffer(0));
    expect(b.length).toBeGreaterThan(4_000);
    expect(b.length).toBeLessThan(40_000); // it travels inside the app's code
    const id3 = b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33;
    const quadro = id3 ? 10 + ((b[6] ?? 0) << 21) + ((b[7] ?? 0) << 14) + ((b[8] ?? 0) << 7) + (b[9] ?? 0) : 0;
    expect(b[quadro]).toBe(0xff);
    expect((b[quadro + 1] ?? 0) & 0xe0).toBe(0xe0);
  });

  it("o arquivo da tela bloqueada do iPhone é um WAV PCM curto", () => {
    const w = readFileSync("ios/App/App/vant-venda.wav");
    expect(w.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(w.readUInt16LE(20)).toBe(1); // PCM
    const segundos = (w.length - 44) / w.readUInt32LE(28);
    expect(segundos).toBeGreaterThan(0.3);
    expect(segundos).toBeLessThan(2);
  });

  it("o arquivo do fim do bloco no iPhone é gerado com as MESMAS notas do app", () => {
    const gerador = readFileSync("scripts/gerar-sons-vant.py", "utf8");
    const lista = (nome: string) => [...(gerador.match(new RegExp(`^${nome} = \\[([\\s\\S]*?)\\]$`, "m"))?.[1] ?? "").matchAll(/\(([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+), "(\w+)"\)/g)]
      .map((x) => ({ f: Number(x[1]), t: Number(x[2]), d: Number(x[3]), p: Number(x[4]), onda: x[5] }));
    expect(lista("SOM_FIM_DO_BLOCO")).toEqual(SOM_FIM_DO_BLOCO.map((x) => ({ f: x.f, t: x.t, d: x.d, p: x.p, onda: x.onda ?? "sine" })));
  });

  it("venda salva: toca o som uma vez e vibra de leve", async () => {
    const a = audioFalso();
    expect(vendaSalva("v1")).toBe(true);
    await tocou();
    expect(a.vendas).toEqual([{ som: "venda" }]);
    expect(a.notas).toHaveLength(0);
    expect(vibrou).toEqual([18]);
  });

  it("vendas seguidas: cada uma tem o seu aviso, e o som é decodificado uma vez só", async () => {
    const a = audioFalso();
    preparar();
    vendaSalva("v1"); vendaSalva("v2"); vendaSalva("v3");
    await tocou();
    expect(a.vendas).toHaveLength(3);
    expect(a.decodificados).toHaveLength(1);
    expect(vibrou).toHaveLength(3);
  });

  it("a MESMA venda avisada de novo (sincronização, reenvio) fica em silêncio", async () => {
    const a = audioFalso();
    vendaSalva("v1");
    expect(vendaSalva("v1")).toBe(false);
    await tocou();
    expect(a.vendas).toHaveLength(1);
    expect(vibrou).toHaveLength(1);
  });

  it("o código de sincronização nunca chama o feedback", () => {
    for (const arq of ["src/shared/lib/livro-defcon.ts", "src/shared/lib/venda-offline.ts", "src/shared/lib/offline-db.ts", "src/shared/lib/offline-sync.ts", "src/shared/lib/fila-defcon.ts"]) {
      expect(readFileSync(arq, "utf8"), arq).not.toMatch(/feedback-venda|vendaSalva|blocoEncerrado/);
    }
  });

  it("venda feita pelo VANT Quick: o app só atualiza a tela, sem tocar de novo", () => {
    // the lock screen already played it: nothing in VANT Quick's web side may announce a sale
    const pasta = "src/features/vant-quick";
    const fontes = readdirSync(pasta, { recursive: true }).map(String).filter((n) => /\.tsx?$/.test(n) && !n.includes(".test."));
    expect(fontes.length).toBeGreaterThan(5);
    for (const n of fontes) expect(readFileSync(`${pasta}/${n}`, "utf8"), n).not.toMatch(/vendaSalva/);
    // natively, only the server's first answer to the tap has a sound: not the resend, not the re-check
    const swift = readFileSync("ios/App/VantQuickCompartilhado/QuickIntents.swift", "utf8");
    expect(swift.match(/tocar: (?!Bool|tocar)/g)).toHaveLength(1);
    expect(swift).toMatch(/estado: "confirmada", texto: confirmada, .*tocar: tipo == "venda"\)/);
  });

  it("DEFCON com internet: o aviso só vem DEPOIS de a venda estar guardada (livro ou fila do aparelho)", () => {
    const linhas = readFileSync("src/hooks/useDefconChallenge.ts", "utf8").split("\n");
    const chamadas = linhas.map((l, i) => ({ l, i })).filter((x) => /\bvendaSalva\(/.test(x.l) && !x.l.startsWith("import"));
    expect(chamadas).toHaveLength(4); // venda e Pix tardio, cada um no caminho do livro e no da fila antiga
    for (const { l, i } of chamadas) {
      const pelaFila = /if \(await queueVendaOffline\(linha, newTotal\)\) vendaSalva\(/.test(l);
      // guardarLancamento lança erro se o aparelho não guardou: a linha seguinte não roda
      const peloLivro = linhas.slice(i - 4, i).some((x) => /await guardarLancamento\(/.test(x));
      expect(pelaFila || peloLivro, `linha ${i + 1}`).toBe(true);
    }
    // o fim do bloco usa o som próprio dele (antes era o "sucesso" das conquistas)
    const fonte = linhas.join("\n");
    expect(fonte).toMatch(/blocoEncerrado\(\{ chave: `\$\{sid \?\? "sem-sessao"\}:\$\{idx\}`/);
    expect(fonte).not.toMatch(/celebrationSounds\.playSuccess\(\)/);
  });

  it("Sons desligado: sem som, a vibração continua; Vibração desligada: sem vibração", async () => {
    const a = audioFalso();
    localStorage.setItem(CHAVE_SONS, "false");
    vendaSalva("v1");
    await tocou();
    expect(a.vendas).toHaveLength(0);
    expect(vibrou).toHaveLength(1);
    definirVibracao(false);
    vendaSalva("v2");
    expect(vibrou).toHaveLength(1);
  });

  it("preparar() destrava o áudio dentro do toque (iPhone); com Sons desligado não mexe no áudio", () => {
    const a = audioFalso();
    preparar();
    expect(a.estado.resumes).toBe(1);
    _zerar(); localStorage.setItem(CHAVE_SONS, "false");
    const b = audioFalso();
    preparar();
    expect(b.estado.resumes).toBe(0);
  });

  it("iPhone: a vibração vai pela ponte nativa", () => {
    audioFalso();
    const nativa = vi.fn();
    usarVibracaoNativa(nativa);
    vendaSalva("v1");
    expect(nativa).toHaveBeenCalledWith("venda");
    expect(vibrou).toHaveLength(0);
  });

  it("fim do bloco: som próprio e vibração mais forte, uma vez por bloco", () => {
    const a = audioFalso();
    expect(blocoEncerrado({ chave: "s1:0", fimMs: 1000, agoraMs: 1500 })).toBe(true);
    expect(a.notas).toEqual(SOM_FIM_DO_BLOCO.map((x) => x.f));
    expect(vibrou).toEqual([[60, 80, 120]]);
    expect(blocoEncerrado({ chave: "s1:0", fimMs: 1000, agoraMs: 2000 })).toBe(false);
    expect(blocoEncerrado({ chave: "s1:1", fimMs: 5000, agoraMs: 5100 })).toBe(true);
  });

  it("iPhone: bloco que acabou com o app fechado não toca o som de novo ao voltar (a notificação já tocou); só vibra", () => {
    const a = audioFalso();
    const nativa = vi.fn();
    usarVibracaoNativa(nativa);
    plat.atual = "ios";
    blocoEncerrado({ chave: "s1:2", fimMs: 0, agoraMs: 10 * 60_000 });
    expect(a.notas).toHaveLength(0);
    expect(nativa).toHaveBeenCalledWith("bloco");
    blocoEncerrado({ chave: "s1:3", fimMs: 0, agoraMs: 1_500 }); // app na tela: o fim do bloco é percebido na hora
    expect(a.notas).toEqual(SOM_FIM_DO_BLOCO.map((x) => x.f));
    plat.atual = "android";                                       // sem notificação no Android: o som toca ao voltar
    blocoEncerrado({ chave: "s1:4", fimMs: 0, agoraMs: 10 * 60_000 });
    expect(a.notas).toHaveLength(SOM_FIM_DO_BLOCO.length * 2);
  });
});
