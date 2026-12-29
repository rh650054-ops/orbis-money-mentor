import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chaveDoLink, guardarEscolha, lerEscolha, somTesteLigado } from "./chave";
import { abrir } from "./som-do-video";

const CHAVE = "A".repeat(43);

describe("teste do som de venda", () => {
  beforeEach(() => { localStorage.clear(); vi.stubGlobal("crypto", webcrypto); });

  it("só liga no link de teste, nunca nos endereços de produção", () => {
    expect(somTesteLigado("orbis-money-mentor-git-x.vercel.app", false)).toBe(true);
    for (const h of ["vantapp.com.br", "app.vantapp.com.br", "app.orbis.inf.br", "localhost", ""]) expect(somTesteLigado(h, false), h).toBe(false);
  });

  it("guarda a chave do link; sem chave no link, usa a guardada", () => {
    expect(chaveDoLink("")).toBeNull();
    expect(chaveDoLink(`#som=${CHAVE}`)).toBe(CHAVE);
    expect(chaveDoLink("")).toBe(CHAVE);
    expect(chaveDoLink("#som=curta")).toBe(CHAVE);
  });

  it("a escolha padrão é o som da VANT e a troca fica guardada", () => {
    expect(lerEscolha()).toBe("vant");
    guardarEscolha("video");
    expect(lerEscolha()).toBe("video");
  });

  it("abre o arquivo cifrado com a chave certa e recusa a errada", async () => {
    const iv = new Uint8Array(12).fill(7);
    const k = await webcrypto.subtle.importKey("raw", new Uint8Array(32), "AES-GCM", false, ["encrypt"]);
    const c = new Uint8Array(await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new Uint8Array([1, 2, 3])));
    const junto = new Uint8Array(12 + c.length);
    junto.set(iv); junto.set(c, 12);
    expect([...new Uint8Array(await abrir(junto.buffer, CHAVE))]).toEqual([1, 2, 3]);
    await expect(abrir(junto.buffer, "B".repeat(43))).rejects.toThrow();
  });

  it("o som do vídeo só está no repositório cifrado (não é um áudio que toca)", () => {
    const b = readFileSync("src/features/som-teste/assets/som-do-video.bin");
    const inicio = b.subarray(0, 4).toString("latin1");
    expect(inicio).not.toMatch(/^(RIFF|ID3|OggS|\xff[\xe0-\xff])/);
  });
});
