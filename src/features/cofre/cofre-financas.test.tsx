/* The REAL Finanças page over an in-memory database: from choosing the vault to the money leaving it. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { gravacoes, mundo, mundoNovo } from "@/test/supabase-falso";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabase-falso"));
import Finances from "@/pages/Finances";

const abrir = (aba: string) => {
  cleanup();
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[`/financas?aba=${aba}`]}><Finances /></MemoryRouter></QueryClientProvider>);
};
const marcada = (id: string) => Number(mundo.atual.tabelas.planned_bills!.find((b) => b.id === id)!.saved_amount);
const moto = () => Number(mundo.atual.tabelas.financial_goals![0]!.current_amount);
const comCofre = (tipo: "conta" | "caixinha" = "conta", conexao = "verde") => { mundo.atual.cofre = { tipo, conexao, falta_vista: 0, saldo_visto: 1500, marcas: [] }; };
const faixa = () => screen.findByRole("region", { name: "Seu cofre" });
const hero = () => screen.findByRole("region", { name: "Mês blindado" });
const texto = (e: HTMLElement) => (e.textContent ?? "").replace(/\u00a0/g, " ");

beforeEach(() => { mundo.atual = mundoNovo(); gravacoes.length = 0; localStorage.clear(); Element.prototype.scrollIntoView = () => undefined; window.scrollTo = () => undefined; });

describe("cofre na tela de Finanças", () => {
  it("banco de dados sem o cofre (produção hoje): nada aparece e o guardado é o marcado", async () => {
    mundo.atual.temCofre = false;
    abrir("planejar");
    expect(texto(await hero())).toContain("R$ 1.200,00");
    expect(screen.queryByRole("region", { name: "Seu cofre" })).toBeNull();
    abrir("raiox");
    await screen.findByText("Suas contas");
    expect(screen.queryByText("Escolher meu cofre")).toBeNull();
  });

  it("sem escolher cofre, o saldo do banco não muda nada", async () => {
    mundo.atual.bancos.forEach((b) => { b.saldo = 10; });
    abrir("planejar");
    expect(texto(await hero())).toContain("R$ 1.200,00");
    expect(screen.queryByRole("region", { name: "Seu cofre" })).toBeNull();
  });

  it("escolhe no Raio-X: conta sem venda primeiro, caixinha somada, aviso na conta de trabalho", async () => {
    abrir("raiox");
    fireEvent.click(await screen.findByRole("button", { name: /Escolher meu cofre/ }));
    const opcoes = await screen.findAllByRole("radio");
    await waitFor(() => expect(screen.getAllByRole("radio")).toHaveLength(3));
    expect(opcoes[0]!.textContent).toContain("Banco Verde");
    expect(texto(screen.getAllByRole("radio")[1]!)).toContain("R$ 350");
    expect(screen.getAllByRole("radio")[2]!.textContent).toContain("Um gasto do guardado pode passar escondido");
    fireEvent.click(screen.getByRole("button", { name: "Usar Banco Verde" }));
    expect(texto(await faixa())).toContain("Bate com o guardado");
    expect(mundo.atual.cofre).toMatchObject({ tipo: "conta", conexao: "verde" });
  });

  it("saiu R$ 420: o aviso abre sozinho, o plano se ajusta e o marcado fica guardado", async () => {
    comCofre();
    mundo.atual.bancos[1]!.saldo = 1080;
    abrir("planejar");
    const aviso = await screen.findByRole("dialog");
    expect(texto(aviso)).toContain("Saiu R$ 420 do seu cofre");
    expect(texto(aviso)).toMatch(/Pras contas.*R\$ 1\.200.*R\$ 1\.080/);
    expect(texto(aviso)).toMatch(/Pros objetivos.*R\$ 300.*R\$ 0/);
    fireEvent.click(within(aviso).getByRole("button", { name: "Entendi" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(texto(await hero())).toContain("R$ 1.080,00");
    expect([marcada("aluguel"), marcada("luz"), marcada("internet"), moto()]).toEqual([900, 180, 120, 300]);
    abrir("planejar");
    expect(texto(await hero())).toContain("R$ 1.080,00");
    expect(screen.queryByRole("dialog")).toBeNull(); // does not nag
  });

  it("acabou de tocar em Guardei: o valor conta na hora, sem alarme, e desfazer volta", async () => {
    comCofre();
    abrir("planejar");
    await faixa();
    const botao = await screen.findByRole("button", { name: /^Guardei R/ });
    fireEvent.click(botao);
    await waitFor(async () => expect(texto(await faixa())).toContain("Esperando o banco mostrar mais"));
    expect(screen.queryByText(/do seu cofre$/)).toBeNull();
    const total = marcada("aluguel") + marcada("luz") + marcada("internet");
    expect(total).toBeGreaterThan(1200);
    expect(mundo.atual.cofre!.marcas[0]!.valor).toBeCloseTo(total - 1200, 1);
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    await waitFor(async () => expect(texto(await faixa())).toContain("Bate com o guardado"));
    expect(marcada("aluguel") + marcada("luz") + marcada("internet")).toBeCloseTo(1200, 2);
  });

  it("banco desconectado e saldo que não chegou: não mexe em nada e não vira zero", async () => {
    comCofre();
    Object.assign(mundo.atual.bancos[1]!, { status: "WAITING_USER_INPUT", lido: new Date(Date.now() - 5 * 86400_000).toISOString() });
    abrir("planejar");
    await waitFor(async () => expect(texto(await faixa())).toContain("Não mexi em nada"));
    expect(screen.getByRole("button", { name: "Autorizar de novo no app do banco" })).toBeTruthy();
    expect(texto(await hero())).toContain("R$ 1.200,00");
    mundo.atual.bancos[1]!.saldo = null;
    abrir("planejar");
    expect(texto(await faixa())).toContain("Saldo não chegou");
    expect(texto(await hero())).toContain("R$ 1.200,00");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("caixinha com menos do que o marcado vira o limite", async () => {
    comCofre("caixinha", "azul");
    mundo.atual.cofre!.saldo_visto = 350;
    abrir("planejar");
    expect(texto(await screen.findByRole("dialog"))).toContain("Faltam R$ 1.150 no seu cofre");
    fireEvent.click(screen.getByRole("button", { name: "Entendi" }));
    expect(texto(await hero())).toContain("R$ 350,00");
  });

  it("conta que recebe venda: avisa que tem venda junto e não oferece a sobra", async () => {
    comCofre("conta", "azul");
    abrir("planejar");
    expect(texto(await faixa())).toContain("Aqui tem venda junto");
    expect(screen.queryByRole("button", { name: /também/ })).toBeNull();
  });

  it("sobra no cofre: guarda nas contas com um toque, sem esperar o banco", async () => {
    comCofre();
    mundo.atual.bancos[1]!.saldo = 1700;
    abrir("planejar");
    fireEvent.click(await screen.findByRole("button", { name: /Guardar R.*200 também/ }));
    await waitFor(async () => expect(texto(await faixa())).toContain("Bate com o guardado"));
    expect(marcada("aluguel")).toBe(1100);
  });

  it("não deixa marcar mais do que o saldo; renomear a conta não apaga o que foi marcado", async () => {
    comCofre();
    mundo.atual.bancos[1]!.saldo = 1080;
    mundo.atual.cofre!.falta_vista = 420;
    mundo.atual.cofre!.saldo_visto = 1080;
    abrir("planejar");
    await faixa();
    const editar = async () => {
      fireEvent.click((await screen.findAllByText("Cartão da loja"))[0]!);
      fireEvent.click(await screen.findByRole("button", { name: /editar conta/ }));
      return screen.findByRole("dialog", { name: "Editar conta" });
    };
    let d = await editar();
    fireEvent.change(within(d).getByDisplayValue("Cartão da loja"), { target: { value: "Cartão" } });
    fireEvent.click(within(d).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(mundo.atual.tabelas.planned_bills!.some((b) => b.name === "Cartão")).toBe(true));
    expect(marcada("internet")).toBe(120);
    mundo.atual.tabelas.planned_bills!.find((b) => b.id === "internet")!.name = "Cartão da loja";
    abrir("planejar");
    await faixa();
    d = await editar();
    const guardado = within(d).getAllByPlaceholderText("0,00")[1]!; // "Já guardado", adjusted to zero by the vault
    fireEvent.change(guardado, { target: { value: "500,00" } });
    expect((guardado as HTMLInputElement).value).toBe("500,00");
    fireEvent.click(within(d).getByRole("button", { name: "Salvar" }));
    await new Promise((r) => setTimeout(r, 50));
    expect(marcada("internet")).toBe(120);
  });

  it("usei pra pagar uma conta: a conta fica paga e o aviso some", async () => {
    comCofre();
    mundo.atual.bancos[1]!.saldo = 1320; // the 180 of Luz left
    abrir("planejar");
    fireEvent.click(await screen.findByRole("button", { name: /Usei pra pagar uma conta/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /Luz/ }));
    await waitFor(() => expect(mundo.atual.tabelas.planned_bills!.find((b) => b.id === "luz")!.paid_cycle).toBeTruthy());
    await waitFor(async () => expect(texto(await faixa())).toContain("Bate com o guardado"), { timeout: 3000 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(moto()).toBe(300);
  });
});
