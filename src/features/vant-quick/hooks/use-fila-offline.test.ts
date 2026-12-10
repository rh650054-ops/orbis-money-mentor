import { describe, expect, it } from "vitest";
import { avisoDaFila } from "./use-fila-offline";

const f = (guardadas: number, revisao = 0, valorGuardado = guardadas * 20) => ({ guardadas, revisao, valorGuardado, outraConta: 0 });

describe("VANT Quick — kept sales message (homologation build 46)", () => {
  it("kept on the phone: says it did not reach the server yet, never 'registrada'", () => {
    const a = avisoDaFila(f(2), null)!;
    expect(a.titulo).toBe("2 vendas guardadas no aparelho");
    expect(a.texto).toContain("ainda não chegaram ao servidor");
    expect(`${a.titulo} ${a.texto}`).not.toMatch(/registrad/i);
  });
  it("synced after the connection came back", () => {
    expect(avisoDaFila(f(0), f(2))?.titulo).toBe("2 vendas guardadas sincronizadas");
  });
  it("review: nothing lost, says what to do", () => {
    const a = avisoDaFila(f(0, 1), f(1))!;
    expect(a.titulo).toBe("1 venda guardada precisa de revisão");
    expect(a.texto).toContain("Nada foi perdido");
  });
  it("nothing new: no message (no repeated toasts on every return to the app)", () => {
    expect(avisoDaFila(f(2), f(2))).toBeNull();
    expect(avisoDaFila(f(0), f(0))).toBeNull();
    expect(avisoDaFila(null, f(2))).toBeNull();
  });
});
