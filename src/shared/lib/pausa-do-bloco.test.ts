import { beforeEach, describe, expect, it } from "vitest";
import { faseAoVoltar, marcarPausa, pausaDesde } from "./pausa-do-bloco";

const H = 3_600_000, INI = Date.parse("2026-12-31T14:24:51.500Z");
const pausa = { sessao: "s1", bloco: 0, inicio: INI, desde: INI + H + 40_000 };
beforeEach(() => localStorage.clear());

describe("coming back to a DEFCON block", () => {
  it("hour running: the clock goes on", () => expect(faseAoVoltar("s1", 0, INI, INI + 10 * 60_000)).toEqual({ fase: "running", restam: 3000 }));
  it.each([0, 9, 299, 301, 7200])("hour over %i s ago, report not seen: the report (it was the break up to 5 min)", (s) =>
    expect(faseAoVoltar("s1", 0, INI, INI + H + s * 1000)).toEqual({ fase: "block_report" }));
  it("the break counts from the moment the report was left, not from the end of the hour", () => {
    marcarPausa(pausa);
    expect(faseAoVoltar("s1", 0, INI, pausa.desde + 60_000)).toEqual({ fase: "break", desde: pausa.desde, restam: 240 });
  });
  it("break already over with the app closed: the report again, never a block started by itself", () => {
    marcarPausa(pausa);
    expect(faseAoVoltar("s1", 0, INI, pausa.desde + 300_000)).toEqual({ fase: "block_report" });
  });
  it("the break of another block, day or restarted hour does not count", () => {
    marcarPausa(pausa);
    expect(pausaDesde("s1", 1, INI)).toBeNull();
    expect(pausaDesde("s2", 0, INI)).toBeNull();
    expect(pausaDesde("s1", 0, INI + 60_000)).toBeNull();
    localStorage.setItem("vant_pausa_do_bloco", "{broken");
    expect(pausaDesde("s1", 0, INI)).toBeNull();
  });
});
