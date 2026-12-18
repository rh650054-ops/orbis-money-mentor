import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const banco = vi.hoisted(() => ({ pix: [] as { id: string; valor: number; em: string }[] }));
const som = vi.hoisted(() => ({ tocou: [] as string[] }));
const avisos = vi.hoisted(() => ({ lista: [] as string[] }));
vi.mock("../api/use-pix-caidos-query", async () => {
  const { useQuery } = await import("@tanstack/react-query");
  return { usePixCaidosQuery: (uid: string | undefined, ativo: boolean) =>
    useQuery({ queryKey: ["pix", uid], enabled: ativo, queryFn: async () => banco.pix }) };
});
vi.mock("@/shared/lib/feedback-venda", () => ({ vendaAprovada: (id: string) => { som.tocou.push(id); return true; } }));
vi.mock("sonner", () => {
  const t = (titulo: string) => { avisos.lista.push(titulo); };
  t.success = (titulo: string) => { avisos.lista.push(titulo); };
  return { toast: t };
});
import { VendasNoPix } from "./vendas-no-pix";

const venda = (id: string, amount: number, hhmm: string, method = "pix") =>
  ({ id, amount, method, created_at: `2026-12-18T${hhmm}:00-03:00` });

function montar(vendas: unknown[], client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const w = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...render(<VendasNoPix userId="u1" sessionSales={vendas} temBanco />, { wrapper: w }), client };
}

beforeEach(() => { banco.pix = []; som.tocou = []; avisos.lista = []; });

describe("VendasNoPix (test)", () => {
  it("shows nothing without Pix sales", () => {
    montar([venda("d", 15, "14:00", "dinheiro")]);
    expect(screen.queryByTestId("vendas-no-pix")).toBeNull();
  });

  it("a Pix already in the bank when the screen opens is approved quietly (no plim for old news)", async () => {
    banco.pix = [{ id: "p1", valor: 20, em: "2026-12-18T14:30:00-03:00" }];
    montar([venda("a", 20, "14:00"), venda("b", 25, "14:05")]);
    expect(await screen.findByText("1 aprovada")).toBeTruthy();
    expect(screen.getByText("1 anotada")).toBeTruthy();
    expect(som.tocou).toEqual([]);
  });

  it("a new Pix sale is announced as 'Venda anotada'", async () => {
    const r = montar([venda("a", 20, "14:00")]);
    await screen.findByText("1 anotada");
    r.rerender(<VendasNoPix userId="u1" sessionSales={[venda("a", 20, "14:00"), venda("b", 30, "14:10")]} temBanco />);
    await waitFor(() => expect(avisos.lista).toContain("Venda anotada"));
  });

  it("when the Pix lands, the sale turns 'Aprovada' with the plim-plim", async () => {
    montar([{ id: "a", amount: 20, method: "pix", created_at: new Date(Date.now() - 30 * 60_000).toISOString() }]);
    await screen.findByText("1 anotada");
    fireEvent.click(screen.getByRole("button", { name: /anotada/ }));
    fireEvent.click(screen.getByRole("button", { name: /simular o Pix/ }));
    expect(await screen.findByText("1 aprovada")).toBeTruthy();
    expect(som.tocou).toEqual(["a"]);
    expect(avisos.lista).toContain("Venda aprovada!");
  });
});
