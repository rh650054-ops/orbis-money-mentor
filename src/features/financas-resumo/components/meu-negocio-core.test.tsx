import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(), rpc: vi.fn(), auth: { getSession: vi.fn() } } }));
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { MeuNegocioCore, leitura } from "./meu-negocio-core";
import { financeiroMesSchema, type FinanceiroMes } from "../api/financeiro-mes-schema";

const sp = (s: string | null | undefined) => (s ?? "").replace(/\u00a0/g, " ");
const caixa = { recebido: 1200, despesas: 0, compras: 0, valor: 1200, pendente: 0, status: "completo" };
const base: FinanceiroMes = financeiroMesSchema.parse({
  mes: "2026-11-01", status: "completo", faturamento: 1200, a_receber: 125, cmv: 300, faturamento_sem_custo: 0,
  sem_custo: { sem_produto: 0, produto_sem_custo: 0 }, despesas_operacionais: 45.2, despesas_banco_nao_somadas: 0,
  lucro_bruto: 900, lucro_operacional: 854.8, margem: 71, margem_vendas_com_custo: 71, dias_com_venda: 3, estoque: 1000.36,
  produtos: { ativos: 1, com_custo: 1 }, divergencia: { dias: 2, total_dias_salvos: 1100 },
  resultados: { apurado: 854.8, estimado: { valor: 854.8, minimo: 854.8, cmv_estimado: 0 }, falta: [], caixa },
});
const ver = (f: Partial<FinanceiroMes>) => render(
  <MemoryRouter initialEntries={["/financas"]}>
    <Routes>
      <Route path="/financas" element={<MeuNegocioCore f={{ ...base, ...f }} />} />
      <Route path="/insights" element={<p>detalhes</p>} />
    </Routes>
  </MemoryRouter>);

describe("Meu negócio · compact (Rick, 29/11/2026 16:18)", () => {
  it("shows only: profit with its seal, revenue, costs, expenses, stock and one button (Raio-X look)", () => {
    ver({});
    expect(screen.getByText("Lucro apurado")).toBeTruthy();
    expect(screen.getByText(/\(Calculado\)/)).toBeTruthy(); // discreet seal (05/12 refino)
    expect(sp(screen.getByText(/^R\$ 855$/).textContent)).toBe("R$ 855");
    expect(screen.getByText("FATURAMENTO")).toBeTruthy();
    expect(screen.getByRole("button", { name: /CUSTOS E DESPESAS/ })).toBeTruthy(); // one figure (17:27)
    expect(screen.queryByText("DESPESAS")).toBeNull();
    expect(sp(screen.getByText(/^Estoque/).textContent)).toBe("Estoque R$ 1.000");
    expect(screen.getByRole("button", { name: "Entender meu lucro" }).className).toMatch(/whitespace-nowrap/);
    expect(screen.getByRole("button", { name: "Entender meu lucro" })).toBeTruthy();
    expect(screen.getByText(/^R\$ 855$/).className).toMatch(/whitespace-nowrap/); // never cut, never wraps
  });

  it("nothing technical or repeated: no saved-day divergence, no receivables, no daily average, no margin, no cash here", () => {
    ver({});
    for (const t of [/Dias salvos/, /diferem das vendas/, /A receber/, /Média diária/, /Margem/, /Resultado de caixa/, /Vendido hoje/]) expect(screen.queryByText(t)).toBeNull();
  });

  it("an estimate is said as Estimado, ONE value on one line (never a range that takes the screen)", () => {
    ver({ status: "incompleto", resultados: { apurado: null, estimado: { valor: 5708.51, minimo: 5341.56, cmv_estimado: 344 },
      falta: [{ tipo: "vendas_sem_custo", valor: 1165, n: 0 }, { tipo: "gastos_para_conferir", valor: 366.95, n: 2 }], caixa } });
    expect(screen.getByText(/\(Estimado\)/)).toBeTruthy(); // discreet seal (05/12 refino)
    const v = screen.getByText(/^R\$ 5\.709$/);
    expect(v.className).toMatch(/whitespace-nowrap/);
    expect(screen.queryByText(/ a R\$ /)).toBeNull();
    expect(sp(screen.getByText(/vendidos sem custo/).textContent)).toBe("R$ 1.165 vendidos sem custo · pode ser até R$ 367 menor");
    // costs + expenses include the estimated cost, the same figure the report shows, so the card adds up
    expect(sp(screen.getByRole("button", { name: /CUSTOS E DESPESAS/ }).textContent)).toMatch(/R\$ 689$/);  // 300 + 344 + 45,20
  });

  it("one tap on CUSTOS E DESPESAS opens the breakdown by category; another tap closes it", () => {
    ver({ despesas_categorias: [{ slug: "combustivel", rotulo: "Combustível", valor: 24 }, { slug: "onibus", rotulo: "Ônibus / passagem", valor: 21.2 }] });
    const b = screen.getByRole("button", { name: /CUSTOS E DESPESAS/ });
    expect(sp(b.textContent)).toMatch(/R\$ 345$/);  // 300 + 45,20
    expect(screen.queryByText("Combustível")).toBeNull();
    fireEvent.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    for (const t of ["Custo dos vendidos", "Combustível", "Ônibus / passagem"]) expect(screen.getByText(t)).toBeTruthy();
    fireEvent.click(b);
    expect(screen.queryByText("Combustível")).toBeNull();
  });

  it("no base to estimate: Incompleto and no number", () => {
    ver({ status: "sem_custos", cmv: 0, resultados: { apurado: null, estimado: { valor: null, minimo: null, cmv_estimado: null }, falta: [{ tipo: "vendas_sem_custo", valor: 1200, n: 0 }], caixa } });
    expect(screen.getByText(/\(Incompleto\)/)).toBeTruthy(); // discreet seal (05/12 refino)
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("'Entender meu lucro' opens the details", () => {
    ver({});
    fireEvent.click(screen.getByRole("button", { name: "Entender meu lucro" }));
    expect(screen.getByText("detalhes")).toBeTruthy();
  });

  it("the server answer is validated: an unknown status is refused", () => {
    expect(() => financeiroMesSchema.parse({ ...base, status: "talvez" })).toThrow();
    expect(leitura({ ...base, status: "completo" }).selo).toBeNull();
  });
});

describe("Completar custos (04/12)", () => {
  it("offers the completion only when part of the cost is unknown and the seller is known", () => {
    const incompleto = { ...base, status: "incompleto" as const, faturamento_sem_custo: 300 };
    const { rerender } = render(<MemoryRouter><MeuNegocioCore f={incompleto} userId="u1" /></MemoryRouter>);
    expect(screen.getByRole("button", { name: /Completar custos/ })).toBeInTheDocument();
    rerender(<MemoryRouter><MeuNegocioCore f={base} userId="u1" /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /Completar custos/ })).toBeNull();
  });
});
