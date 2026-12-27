import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DiaEHora } from "./components/dia-e-hora";
import { textosDoAviso } from "./lib/aviso-do-app";
import { diasPraVender, diasQueSobram, fimDoTeste } from "./lib/dias";
import { listaDoDia, melhorHora, planoInicial, telaDepoisDoDia } from "./lib/fechamento";
import { montarPlano } from "./lib/plano-do-comeco";
import type { ResumoComeco } from "./types";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const resumo = (r: Partial<ResumoComeco> = {}): ResumoComeco => ({
  hoje: "2026-12-29", fim: "2026-12-30", assinante: false, dias_vendidos: 1, vendido: 170, vendido_hoje: 170, gasto: 40, gasto_hoje: 40,
  vendas: 17, no_pix: 4, abordagens_hoje: 0, lugar: 130, horas: [{ hora: 9, total: 40 }, { hora: 11, total: 90 }, { hora: 14, total: 40 }], pode_dia_extra: false, ...r,
});

describe("começo: os 3 dias grátis", () => {
  it("oferece de amanhã até 7 dias depois do cadastro", () => {
    expect(diasPraVender("2026-12-25").map((d) => d.curto)).toEqual(["sáb 26", "dom 27", "seg 28", "ter 29", "qua 30", "qui 31", "sex 1"]);
    expect(diasPraVender("2026-12-30", "2026-12-25").map((d) => d.data)).toEqual(["2026-12-31", "2027-01-01"]);
    expect(diasPraVender("2027-01-01", "2026-12-25")).toEqual([]);
  });

  it.each([
    ["2026-12-26", "2026-12-28", 3], // tomorrow: same end as the old rule (sign-up + 3)
    ["2026-12-30", "2027-01-01", 3], // last day that still gives the 3 days
    ["2026-12-31", "2027-01-01", 2],
    ["2027-01-01", "2027-01-01", 1],
  ])("cadastro 25/12, marcou %s: vai até %s (%i dias)", (marcado, fim, sobram) => {
    expect(fimDoTeste("2026-12-25", marcado)).toBe(fim);
    expect(diasQueSobram("2026-12-25", marcado)).toBe(sobram);
  });

  it("não deixa marcar sem hora e entrega dia e hora escolhidos", () => {
    const onMarcar = vi.fn();
    render(<DiaEHora dias={diasPraVender("2026-12-25")} cadastro="2026-12-25" diaria={250} data={null} hora={null} onMarcar={onMarcar} onAgora={vi.fn()} />);
    expect(screen.getByRole("button", { name: "ESCOLHE A HORA" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /dom 27/ }));
    fireEvent.click(screen.getByRole("button", { name: "9h" }));
    fireEvent.click(screen.getByRole("button", { name: "MARCAR MEU DIA" }));
    expect(onMarcar).toHaveBeenCalledWith("2026-12-27", 9);
  });

  it("a meta do dia é a mesma conta do Editar planejamento", () => {
    expect(montarPlano(4800, 6, 9)).toMatchObject({ diaria: 200, semana: 1200, horaInicio: 9 });
  });
});

describe("começo: os avisos", () => {
  const { lista } = textosDoAviso({ dia: "2026-12-29", hora: 9 }, "2026-12-26", "2026-12-31", 200);
  const em = (iso: string) => lista.filter((t) => t.desde <= Date.parse(iso)).at(-1)?.titulo;
  it.each([
    ["2026-12-28T19:00:00-03:00", "Amanhã é o seu dia"],
    ["2026-12-29T09:00:00-03:00", "Hoje é o dia que você marcou"],
    ["2026-12-29T10:00:00-03:00", "Ainda dá tempo de começar"],
    ["2026-12-30T09:00:00-03:00", "Bora vender hoje?"],
    ["2026-12-31T09:00:00-03:00", "Hoje é seu último dia grátis"],
    ["2027-01-03T09:00:00-03:00", "Suas vendas estão guardadas"],
  ])("às %s o celular mostra: %s", (quando, titulo) => expect(em(quando)).toBe(titulo));
  it("abre no DEFCON no dia marcado", () => expect(lista.find((t) => t.titulo.startsWith("Hoje é o dia"))).toMatchObject({ url: "/defcon?primeiro=1" }));
});

describe("começo: o que vem depois de fechar o dia", () => {
  it.each<[string, Partial<ResumoComeco> | null, ReturnType<typeof telaDepoisDoDia>]>([
    ["1º dia: sem oferta, só o dia 2", {}, "dia1"],
    ["2º dia de venda: a oferta principal", { dias_vendidos: 2 }, "oferta"],
    ["2º dia que também é o último: continua sendo a oferta", { dias_vendidos: 2, hoje: "2026-12-30" }, "oferta"],
    ["3º dia, último do teste: o lembrete", { dias_vendidos: 3, hoje: "2026-12-30" }, "ultimo"],
    ["teste longo no 3º dia: sem oferta", { dias_vendidos: 3 }, "hora"],
    ["dia sem venda: nada", { vendido_hoje: 0 }, null],
    ["já assina: nada", { assinante: true, dias_vendidos: 2 }, null],
    ["conta antiga: nada", null, null],
  ])("%s", (_nome, r, tela) => expect(telaDepoisDoDia(r ? resumo(r) : null)).toBe(tela));

  it("o plano que vem marcado segue o jeito que a pessoa recebe", () => {
    expect(planoInicial(resumo({ vendas: 10, no_pix: 5 }))).toBe("mensal");
    expect(planoInicial(resumo({ vendas: 10, no_pix: 4 }))).toBe("essencial");
    expect(planoInicial(resumo({ vendas: 0, no_pix: 0 }))).toBe("essencial");
  });

  it("só fala da melhor hora quando tem venda pra dizer", () => {
    expect(melhorHora(resumo())).toBe(11);
    expect(melhorHora(resumo({ vendas: 2 }))).toBeNull();
  });

  it("a lista do dia 2 marca só o que foi feito", () => {
    const { fazer, testar } = listaDoDia(resumo({ vendido_hoje: 210, lugar: 120, abordagens_hoje: 3 }), { diaria: 200, lugarAntes: 130, abriu: ["sinal"], temPlano: true });
    expect([...fazer, ...testar].map((i) => [i.id, i.feito])).toEqual([["meta", true], ["ranking", true], ["sinal", true], ["abordagem", true], ["banco", false]]);
    // no Pix, or the app of the store: the report instead of the preview of the Pro
    expect(listaDoDia(resumo({ no_pix: 0 }), { diaria: 200, lugarAntes: null, abriu: [], temPlano: true }).testar.at(-1)?.id).toBe("relatorio");
    expect(listaDoDia(resumo(), { diaria: 200, lugarAntes: null, abriu: [], temPlano: false }).testar.at(-1)?.id).toBe("relatorio");
  });
});
