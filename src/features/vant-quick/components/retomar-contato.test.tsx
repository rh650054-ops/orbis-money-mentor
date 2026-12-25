import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatarZap, resumoTeste, zapCompleto } from "../lib/confianca";

let rascunho: string | null = null;
const anotados: string[] = [];
vi.mock("../api/ponte", () => ({
  quick: {
    retomarContato: async () => { const r = rascunho; rascunho = null; return r; },
    anotarContato: async (n: string) => { anotados.push(n); return true; },
  },
}));
import { RetomarContato } from "./retomar-contato";

beforeEach(() => { rascunho = null; anotados.length = 0; });

describe("Pix da confiança: the app opened in the middle of the typing", () => {
  it("goes on with the digits already typed and writes the number down", async () => {
    rascunho = "1190000";
    render(<RetomarContato />);
    await screen.findByText("(11) 90000");
    expect(screen.getByLabelText("Anotar contato")).toBeDisabled();
    for (const d of "1234") fireEvent.click(screen.getByRole("button", { name: d }));
    expect(screen.getByLabelText("Número digitado")).toHaveTextContent("(11) 90000 1234");
    fireEvent.click(screen.getByLabelText("Anotar contato"));
    await waitFor(() => expect(anotados).toEqual(["11900001234"]));
    await waitFor(() => expect(screen.queryByLabelText("Anotar contato")).toBeNull());
  });

  it("shows nothing when nobody was typing", async () => {
    render(<RetomarContato />);
    await Promise.resolve();
    expect(screen.queryByLabelText("Anotar contato")).toBeNull();
  });
});

describe("numbers and the test's result", () => {
  it("formats while typing and knows a complete mobile", () => {
    expect(["1", "119", "1190000", "11900001234"].map(formatarZap)).toEqual(["(1", "(11) 9", "(11) 90000", "(11) 90000 1234"]);
    expect([zapCompleto("11900001234"), zapCompleto("1190000123"), zapCompleto("11200001234")]).toEqual([true, false, false]);
  });
  it("averages only the numbers typed on the widget", () => {
    const c = (id: string, duracaoMs?: number) => ({ id, numero: "11900001234", quando: 1, duracaoMs });
    expect(resumoTeste({ itens: [c("a", 4000), c("b", 8000), c("c")], escapes: 1 })).toEqual({ anotados: 3, media: 6000, ateSeis: 1, medidos: 2, escapes: 1 });
  });
});
