import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DesfazerUltimaVenda, ultimaVendaDesfazivel } from "./desfazer-ultima-venda";

const agora = new Date("2026-12-04T15:00:10Z").getTime();
const v = (id: string, s: number, extra = {}) => ({ id, amount: 10, method: "pix", created_at: new Date(agora - s * 1000).toISOString(), ...extra });

describe("undo last sale", () => {
  it("targets exactly the newest sale by its id", () => {
    expect(ultimaVendaDesfazivel([v("a", 5), v("b", 2), v("c", 4)], agora)?.id).toBe("b");
  });
  it("two quick legitimate sales of the same value are two sales: undo targets only the last one", () => {
    expect(ultimaVendaDesfazivel([v("a", 1), v("b", 0.5)], agora)?.id).toBe("b");
  });
  it("disappears after a few seconds (never blocks anything)", () => {
    expect(ultimaVendaDesfazivel([v("a", 30)], agora)).toBeNull();
  });
  it("never offers a tip or a late Pix", () => {
    expect(ultimaVendaDesfazivel([v("a", 1, { method: "gorjeta" }), v("b", 1, { late: true })], agora)).toBeNull();
  });
  it("a second tap does not undo again (idempotent on the screen)", () => {
    vi.useFakeTimers(); vi.setSystemTime(agora);
    const onDesfazer = vi.fn();
    render(<DesfazerUltimaVenda vendas={[v("a", 1)]} onDesfazer={onDesfazer} />);
    const botao = screen.getByRole("button", { name: /Desfazer a última venda/ });
    fireEvent.click(botao);
    expect(screen.queryByRole("button", { name: /Desfazer a última venda/ })).toBeNull();
    expect(onDesfazer).toHaveBeenCalledTimes(1);
    expect(onDesfazer.mock.calls[0]?.[0]?.id).toBe("a");
    vi.useRealTimers();
  });
});
