import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const plat = vi.hoisted(() => ({ atual: "web" as "web" | "ios" | "android" }));
vi.mock("./platform", () => ({ plataforma: () => plat.atual }));
import {
  CHAVE_SONS, SOM_FIM_DO_BLOCO, SOM_VENDA, _zerar, blocoEncerrado, definirVibracao, duracao, preparar, usarVibracaoNativa, vendaSalva,
} from "./feedback-venda";

/** A fake AudioContext that records every oscillator started. */
function audioFalso() {
  const notas: number[] = [];
  const tocouArquivo: unknown[] = [];
  const estado = { state: "suspended" as string, resumes: 0 };
  class AC {
    currentTime = 0;
    destination = {};
    get state() { return estado.state; }
    resume() { estado.resumes += 1; estado.state = "running"; return Promise.resolve(); }
    createOscillator() { const o = { type: "sine", frequency: { value: 0 }, connect() {}, start() { notas.push(o.frequency.value); }, stop() {} }; return o; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    decodeAudioData() { return Promise.resolve({ arquivo: true }); }
    createBufferSource() { const f = { buffer: null as unknown, connect() {}, start() { tocouArquivo.push(f.buffer); } }; return f; }
  }
  (window as unknown as { AudioContext: unknown }).AudioContext = AC;
  return { notas, estado, tocouArquivo };
}

describe("feedback da venda e do fim do bloco", () => {
  let vibrou: unknown[];
  beforeEach(() => {
    _zerar(); localStorage.clear(); plat.atual = "web"; vibrou = [];
    (navigator as unknown as { vibrate: (p: unknown) => boolean }).vibrate = (p) => { vibrou.push(p); return true; };
  });

  it("som da venda é curto (0,3 a 0,5 s) e diferente do som de fim de bloco", () => {
    expect(duracao(SOM_VENDA)).toBeGreaterThanOrEqual(0.3);
    expect(duracao(SOM_VENDA)).toBeLessThanOrEqual(1);   // the synthesised stand-in   // 10/12: "dinheiro caindo na conta", still under a second
    expect(SOM_FIM_DO_BLOCO.map((x) => x.f)).not.toEqual(SOM_VENDA.map((x) => x.f));
    expect(duracao(SOM_FIM_DO_BLOCO)).toBeGreaterThan(duracao(SOM_VENDA));
  });

  it("os arquivos do iPhone (tela bloqueada, notificação) são gerados com as MESMAS notas do app", () => {
    const gerador = readFileSync("scripts/gerar-sons-vant.py", "utf8");
    const lista = (nome: string) => [...(gerador.match(new RegExp(`^${nome} = \\[([\\s\\S]*?)\\]$`, "m"))?.[1] ?? "").matchAll(/\(([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+), "(\w+)"\)/g)]
      .map((x) => ({ f: Number(x[1]), t: Number(x[2]), d: Number(x[3]), p: Number(x[4]), onda: x[5] }));
    const comOnda = (som: typeof SOM_VENDA) => som.map((x) => ({ f: x.f, t: x.t, d: x.d, p: x.p, onda: x.onda ?? "sine" }));
    expect(gerador).not.toMatch(/^SOM_VENDA = /m);   // 10/12: the sale sound is Rick's file, not generated
    expect(lista("SOM_FIM_DO_BLOCO")).toEqual(comOnda(SOM_FIM_DO_BLOCO));
  });

  it("venda salva: toca o som e vibra de leve", () => {
    const a = audioFalso();
    expect(vendaSalva("v1")).toBe(true);
    expect(a.notas).toEqual(SOM_VENDA.map((x) => x.f));
    expect(vibrou).toEqual([18]);
  });

  it("vendas seguidas: cada uma tem o seu aviso", () => {
    const a = audioFalso();
    vendaSalva("v1"); vendaSalva("v2"); vendaSalva("v3");
    expect(a.notas).toHaveLength(SOM_VENDA.length * 3);
    expect(vibrou).toHaveLength(3);
  });

  it("a MESMA venda avisada de novo (sincronização, reenvio) fica em silêncio", () => {
    const a = audioFalso();
    vendaSalva("v1");
    expect(vendaSalva("v1")).toBe(false);
    expect(a.notas).toHaveLength(SOM_VENDA.length);
    expect(vibrou).toHaveLength(1);
  });

  it("o código de sincronização nunca chama o feedback", () => {
    for (const arq of ["src/shared/lib/livro-defcon.ts", "src/shared/lib/venda-offline.ts", "src/shared/lib/offline-db.ts", "src/shared/lib/offline-sync.ts", "src/shared/lib/fila-defcon.ts"]) {
      expect(readFileSync(arq, "utf8"), arq).not.toMatch(/feedback-venda|vendaSalva|blocoEncerrado/);
    }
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

  it("Sons desligado: sem som, a vibração continua; Vibração desligada: sem vibração", () => {
    const a = audioFalso();
    localStorage.setItem(CHAVE_SONS, "false");
    vendaSalva("v1");
    expect(a.notas).toHaveLength(0);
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

  it("10/12: a venda toca o arquivo escolhido pelo Rick (alto), e o sintetizado só enquanto ele carrega", async () => {
    const a = audioFalso();
    const antes = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })) as unknown as typeof fetch;
    try {
      preparar();                                   // the tap: loads the file
      await new Promise((r) => setTimeout(r, 0));
      expect(globalThis.fetch).toHaveBeenCalledWith("/sons/vant-venda.mp3");
      vendaSalva("arq1");
      expect(a.tocouArquivo).toEqual([{ arquivo: true }]);
      expect(a.notas).toHaveLength(0);              // no synthesised notes once the file is there
    } finally { globalThis.fetch = antes; }
  });
});

