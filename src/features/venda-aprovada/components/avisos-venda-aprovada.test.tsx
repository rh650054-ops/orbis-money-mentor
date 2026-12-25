import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const banco = vi.hoisted(() => ({ pix: [] as { id: string; valor: number; em: string }[] }));
const som = vi.hoisted(() => ({ tocou: [] as string[] }));
const avisos = vi.hoisted(() => ({ lista: [] as { titulo: string; texto?: string }[] }));
vi.mock("../api/use-pix-caidos-query", async () => {
  const { useQuery } = await import("@tanstack/react-query");
  return { usePixCaidosQuery: (uid: string | undefined, ativo: boolean) =>
    useQuery({ queryKey: ["pix", uid], enabled: ativo, queryFn: async () => banco.pix }) };
});
vi.mock("@/shared/lib/feedback-venda", () => ({ vendaAprovada: (id: string) => { som.tocou.push(id); return true; } }));
vi.mock("sonner", () => {
  const t = (titulo: string, o?: { description?: string }) => { avisos.lista.push({ titulo, texto: o?.description }); };
  t.success = (titulo: string, o?: { description?: string }) => { avisos.lista.push({ titulo, texto: o?.description }); };
  return { toast: t };
});
import { AvisosVendaAprovada, SIMULAR_APOS_MS } from "./avisos-venda-aprovada";

const venda = (id: string, amount: number, iso: string, method = "pix") => ({ id, amount, method, created_at: iso });
const haMinutos = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const titulos = () => avisos.lista.map((a) => a.titulo);

function montar(vendas: unknown[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const w = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return render(<AvisosVendaAprovada userId="u1" sessionSales={vendas} />, { wrapper: w });
}

beforeEach(() => { banco.pix = []; som.tocou = []; avisos.lista = []; });
afterEach(() => { vi.useRealTimers(); });

describe("AvisosVendaAprovada (test)", () => {
  it("draws nothing on the Foco (Rick 25/12: no list there)", () => {
    const r = montar([venda("a", 20, haMinutos(5))]);
    expect(r.container.innerHTML).toBe("");
  });

  it("a Pix already in the bank when the screen opens stays quiet (no sound for old news)", async () => {
    banco.pix = [{ id: "p1", valor: 20, em: haMinutos(1) }];
    montar([venda("a", 20, haMinutos(30))]);
    await new Promise((r) => setTimeout(r, 30));
    expect(som.tocou).toEqual([]);
    expect(avisos.lista).toEqual([]);
  });

  it("a cash sale gets no notice", async () => {
    const r = montar([]);
    r.rerender(<QueryClientProvider client={new QueryClient()}><AvisosVendaAprovada userId="u1" sessionSales={[venda("d", 15, haMinutos(0), "dinheiro")]} /></QueryClientProvider>);
    await new Promise((res) => setTimeout(res, 30));
    expect(avisos.lista).toEqual([]);
  });

  it("new Pix sale: 'Venda anotada', then the simulated Pix lands: sound + 'Venda aprovada!'", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const w = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const r = render(<AvisosVendaAprovada userId="u1" sessionSales={[]} />, { wrapper: w });
    await waitFor(() => expect(client.isFetching()).toBe(0));
    r.rerender(<AvisosVendaAprovada userId="u1" sessionSales={[venda("b", 30, haMinutos(0))]} />);
    await waitFor(() => expect(titulos()).toEqual(["Venda anotada"]));
    expect(som.tocou).toEqual([]);
    await act(async () => { vi.advanceTimersByTime(SIMULAR_APOS_MS + 10); });
    await waitFor(() => expect(som.tocou).toEqual(["b"]));
    const aprovada = avisos.lista.find((a) => a.titulo === "Venda aprovada!");
    expect(aprovada?.texto).toMatch(/R\$\s?30,00 da venda das \d\d:\d\d caiu no banco\. \(Pix simulado no teste\)/);
  });

  it("a real Pix of the same value after the sale approves it without the 'simulado' note", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const w = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const r = render(<AvisosVendaAprovada userId="u1" sessionSales={[]} />, { wrapper: w });
    await waitFor(() => expect(client.isFetching()).toBe(0));
    r.rerender(<AvisosVendaAprovada userId="u1" sessionSales={[venda("c", 20, haMinutos(1))]} />);
    banco.pix = [{ id: "real1", valor: 20, em: haMinutos(0) }];
    await act(async () => { await client.invalidateQueries(); });
    await waitFor(() => expect(som.tocou).toEqual(["c"]));
    expect(avisos.lista.find((a) => a.titulo === "Venda aprovada!")?.texto).not.toMatch(/simulado/);
    await act(async () => { vi.advanceTimersByTime(SIMULAR_APOS_MS + 10); });
    expect(som.tocou).toEqual(["c"]);
  });
});
