import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MesBlindadoHero } from "./MesBlindadoHero";
import { ObjetivosLista } from "./ObjetivosLista";
import { leituraPlanejar } from "./VantPercebeuPlanejar";
import { ContasDoMes } from "./ContasDoMes";
import { VencidasCard } from "./VencidasCard";
import type { ContaVM } from "./tipos";

const conta = (o: Partial<ContaVM>): ContaVM => ({
  id: "c", nome: "Conta", valor: 100, guardado: 0, falta: 100, venceEm: 5, vencida: false, pagaCiclo: false,
  coberta: false, risco: "medio", cartao: false, faturaAberta: false, porDia: 20, diasUteis: 5, plano: null, ...o,
});

const acoes = { onAbrir: () => {}, onResolver: () => {}, onReabrir: () => {}, onAdicionar: () => {}, onVerVencidas: () => {} };

describe("Planejar", () => {
  it("minhas contas: prévia com 4 (próximas e pagas), vencidas apontam pro card, resto em 'Ver todas'", () => {
    const contas = [
      conta({ id: "v", nome: "Nubank Crédito", vencida: true, venceEm: -21 }),
      ...Array.from({ length: 6 }, (_, i) => conta({ id: `p${i}`, nome: `Conta ${i}`, venceEm: i + 1 })),
    ];
    render(<ContasDoMes contas={contas} onPaguei={async () => true} {...acoes} />);
    expect(screen.getByText("1 vencida no card acima")).toBeTruthy();
    expect(screen.queryByText("Nubank Crédito")).toBeNull();
    expect(screen.getByText("Conta 3")).toBeTruthy();
    expect(screen.queryByText("Conta 4")).toBeNull();
    expect(screen.getByText("Ver todas as contas")).toBeTruthy();
  });

  it("linha da conta (06/12): 'Vence dia X' / 'Pago' e o toque abre a folha da conta (onde fica o Paguei)", () => {
    const onAbrir = vi.fn();
    const venceDia = new Date(); venceDia.setDate(venceDia.getDate() + 4);
    render(<ContasDoMes contas={[conta({ id: "a", nome: "Aluguel", venceEm: 4 }), conta({ id: "c", nome: "Celular", pagaCiclo: true, venceEm: 10 })]}
      onPaguei={async () => true} {...acoes} onAbrir={onAbrir} />);
    expect(screen.getByText(`Vence dia ${venceDia.getDate()}`)).toBeTruthy();
    expect(screen.getByText("Pago")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Aluguel/ }));
    expect(onAbrir).toHaveBeenCalledWith("a");
  });

  it("vencidas: plano de quitação simula por dia útil e usa o prazo escolhido", async () => {
    const onPlano = vi.fn(async () => true);
    const simular = (falta: number, dias: number) => ({ porDia: falta / dias, quita: "08/10" });
    render(<VencidasCard contas={[conta({ id: "v", nome: "Cartão Mais", vencida: true, venceEm: -6, falta: 300 })]}
      onPlano={onPlano} onPaga={async () => true} simular={simular} />);
    fireEvent.click(screen.getByRole("button", { name: "Montar plano" }));
    fireEvent.click(screen.getByRole("button", { name: "10 dias" }));
    expect(screen.getByText("R$ 30,00")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Usar este plano" }));
    await waitFor(() => expect(onPlano).toHaveBeenCalledWith(["v"], 10));
  });

  it("Mês Blindado (06/12): % do mês protegido, guardados de X e quanto falta", () => {
    render(<MesBlindadoHero custo={2000} protegido={1200} diasRestantes={8} onVerContas={() => {}} onAjustar={() => {}} />);
    expect(screen.getByRole("img", { name: "60% do mês protegido" })).toBeTruthy();
    expect(screen.getByText(/Guardados de R\$\s2\.000,00/)).toBeTruthy();
    expect(screen.getByText(/Faltam R\$\s800 para blindar seu mês/)).toBeTruthy();
  });

  it("objetivos (06/12): vazio mostra 'Criar meu primeiro objetivo'", () => {
    const onCriar = vi.fn();
    render(<ObjetivosLista objetivos={[]} onAbrir={() => {}} onCriar={onCriar} />);
    fireEvent.click(screen.getByRole("button", { name: /Criar meu primeiro objetivo/ }));
    expect(onCriar).toHaveBeenCalled();
  });

  it("VANT Percebeu do Planejar: conta perto sem reserva primeiro; senão o ritmo; blindado", () => {
    const contas = [conta({ id: "a", nome: "Aluguel", venceEm: 4, falta: 500 }), conta({ id: "i", nome: "Internet", venceEm: 9 })];
    expect(leituraPlanejar(contas, 800, 100)).toMatch(/^Aluguel vence em 4 dias e ainda faltam R\$\s500/);
    expect(leituraPlanejar([conta({ venceEm: 12 })], 800, 100)).toMatch(/^Guardando R\$\s100 por dia de trabalho/);
    expect(leituraPlanejar(contas, 0, 0)).toMatch(/blindado/);
    expect(leituraPlanejar([], 800, 100)).toBeNull();
  });
});
