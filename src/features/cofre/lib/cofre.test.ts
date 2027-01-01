import { describe, expect, it } from "vitest";
import { cofreSchema, type Cofre, type Marca } from "../types";
import { aplicarCofre, deveAvisar, deveLembrar, lerCofre, situacaoDoCofre, somarAoMarcado } from "./cofre";

const AGORA = Date.parse("2027-01-12T17:10:00Z");
const ha = (h: number) => new Date(AGORA - h * 3600_000).toISOString();
const guardei = (valor: number, h: number, saldo_antes: number | null = 1500): Marca => ({ valor, motivo: "guardou", saldo_antes, em: ha(h) });
const cofre = (o: Partial<Cofre> = {}): Cofre => ({
  tipo: "conta", conexao: "verde", banco: "Banco Verde", status: "UPDATED", ativo: true, recebe_venda: false,
  saldo: 1500, lido_em: ha(0.1), falta_vista: 0, saldo_visto: 1500, marcas: [], ...o,
});
const conta = (id: string, amount: number, saved_amount: number, vence: number | null, paid = false) => ({ id, amount, saved_amount, paid, vence });
const contas = [conta("aluguel", 1400, 900, 15), conta("luz", 180, 180, 10), conta("internet", 980, 120, 25)];
const moto = { id: "moto", target_amount: 2000, current_amount: 300, status: "active", prazo: "medio" };
const quando = (c: { vence: number | null }) => c.vence;
const aplicar = (limite: number | null, metas = [moto]) => aplicarCofre(contas, metas, limite, quando);
const ler = (c: Cofre, desconectado = false) => lerCofre(c, desconectado, AGORA)!;

describe("cofre: o guardado nunca passa do saldo", () => {
  it("sem cofre (limite vazio) devolve as MESMAS listas: tudo igual a hoje", () => {
    const a = aplicar(null);
    expect(a.contas).toBe(contas);
    expect(a.metas[0]).toBe(moto);
    expect(a.falta).toBe(0);
  });
  it("saldo cobre tudo: nada muda", () => expect(aplicar(1500).contas).toBe(contas));
  it("o exemplo do desenho: saiu R$ 420, objetivo zera e a conta que vence mais longe perde o resto", () => {
    const a = aplicar(1080);
    expect([a.marcado, a.falta, a.nasContas, a.nosObjetivos]).toEqual([1500, 420, 1080, 0]);
    expect(a.metas[0]!.current_amount).toBe(0);
    expect(a.contas.map((c) => c.saved_amount)).toEqual([900, 180, 0]);
  });
  it("o que a pessoa marcou não é alterado", () => {
    aplicar(0);
    expect(contas.map((c) => c.saved_amount)).toEqual([900, 180, 120]);
    expect(moto.current_amount).toBe(300);
  });
  it("conta sem data perde antes; objetivo de longo prazo antes do curto", () => {
    const a = aplicarCofre([conta("a", 100, 100, 5), conta("b", 100, 100, null)],
      [{ ...moto, id: "curto", prazo: "curto", current_amount: 100 }, { ...moto, id: "longo", prazo: "longo", current_amount: 100 }], 150, quando);
    expect(a.metas.map((m) => m.current_amount)).toEqual([0, 0]);
    expect(a.contas.map((c) => c.saved_amount)).toEqual([100, 50]);
  });
  it("conta paga e objetivo conquistado ficam fora da conta", () => {
    const a = aplicarCofre([conta("paga", 500, 500, 1, true), conta("x", 100, 100, 2)], [{ ...moto, status: "completed" }], 100, quando);
    expect([a.marcado, a.falta]).toEqual([100, 0]);
  });
  it("saldo negativo (cheque especial) conta como zero guardado", () => {
    expect(ler(cofre({ saldo: -200 })).limite).toBe(0);
  });
  it("centavos fecham certo", () => {
    const a = aplicarCofre([conta("a", 33.34, 33.33, 1), conta("b", 33.34, 33.34, 2)], [], 50.01, quando);
    expect(a.nasContas).toBe(50.01);
  });
});

describe("cofre: saldo atrasado não corta quem acabou de tocar em Guardei", () => {
  it("o valor novo vale na hora e a faixa diz que espera o banco", () => {
    const c = cofre({ marcas: [guardei(80, 0.5)], lido_em: ha(1) });
    const l = ler(c);
    expect([l.esperando, l.limite]).toEqual([80, 1580]);
    expect(situacaoDoCofre(c, l, 1580)).toEqual({ situacao: "esperando", valor: 80 });
  });
  it("o banco mostrou: não conta duas vezes", () => expect(ler(cofre({ saldo: 1580, marcas: [guardei(80, 2)] })).limite).toBe(1580));
  it("mostrou só uma parte", () => expect(ler(cofre({ saldo: 1530, marcas: [guardei(80, 2)] })).esperando).toBe(50));
  it("dois Guardei seguidos", () => expect(ler(cofre({ saldo: 1580, marcas: [guardei(80, 3), guardei(40, 1, 1580)] })).limite).toBe(1620));
  it("desfazer tira da espera", () => expect(ler(cofre({ marcas: [guardei(80, 2), guardei(-80, 1)] })).esperando).toBe(0));
  it("passou um dia e o banco leu de novo sem o dinheiro: aí corta", () => expect(ler(cofre({ marcas: [guardei(80, 30)] })).limite).toBe(1500));
  it("caixinha é lida 1 vez por dia: espera dois dias", () => {
    expect(ler(cofre({ tipo: "caixinha", marcas: [guardei(80, 30)] })).limite).toBe(1580);
    expect(ler(cofre({ tipo: "caixinha", marcas: [guardei(80, 50)] })).limite).toBe(1500);
  });
});

describe("cofre: banco parado ou saldo desconhecido não vira zero", () => {
  it("saldo que não chegou: nenhum limite, nenhum aviso", () => {
    const c = cofre({ saldo: null });
    const l = ler(c);
    expect(l.limite).toBeNull();
    expect(aplicar(l.limite).contas).toBe(contas);
    expect(deveAvisar(c, l, 0)).toBe(false);
    expect(situacaoDoCofre(c, l, 1500).situacao).toBe("parado");
  });
  it("o banco manda o número como texto e o vazio continua vazio", () => {
    expect(cofreSchema.parse({ ...cofre(), saldo: "1500.00" }).saldo).toBe(1500);
    expect(cofreSchema.parse({ ...cofre(), saldo: null }).saldo).toBeNull();
  });
  it("conexão vencida: mantém o último saldo, não avisa e diz que está sem leitura", () => {
    const c = cofre({ saldo: 1080 });
    const l = ler(c, true);
    expect(l.limite).toBe(1080);
    expect(deveAvisar(c, l, 420)).toBe(false);
    expect(situacaoDoCofre(c, l, 1500).situacao).toBe("parado");
  });
  it("banco parado há 10 dias: o Guardei de 3 dias atrás continua valendo", () => {
    expect(ler(cofre({ lido_em: ha(240), marcas: [guardei(80, 72)] })).limite).toBe(1580);
  });
  it("nunca leu: nada é cortado do que foi marcado", () => expect(ler(cofre({ lido_em: null, marcas: [guardei(80, 900)] })).limite).toBe(1580));
  it("banco desligado do app, ou sem conta separada: sem cofre", () => {
    expect(lerCofre(cofre({ ativo: false }))).toBeNull();
    expect(lerCofre(cofre({ tipo: "nenhum" }))).toBeNull();
    expect(lerCofre(null)).toBeNull();
  });
});

describe("cofre: aviso e estados da faixa", () => {
  it("avisa uma vez; depois do Entendi, só se faltar mais", () => {
    const l = ler(cofre({ saldo: 1080 }));
    expect(deveAvisar(cofre({ saldo: 1080 }), l, 420)).toBe(true);
    expect(deveAvisar(cofre({ saldo: 1080, falta_vista: 420 }), l, 420)).toBe(false);
    expect(deveAvisar(cofre({ saldo: 980, falta_vista: 420 }), l, 520)).toBe(true);
  });
  it("o dinheiro voltou: esquece o aviso antigo, pra avisar de novo se sair outra vez", () => {
    expect(deveLembrar(cofre({ falta_vista: 420, saldo_visto: 1080 }), ler(cofre()), 0)).toBe(true);
    expect(deveLembrar(cofre(), ler(cofre()), 0)).toBe(false);
  });
  it("conta que recebe venda: avisa do risco e não oferece guardar a sobra", () => {
    const c = cofre({ recebe_venda: true, saldo: 2310 });
    expect(situacaoDoCofre(c, ler(c), 1500).situacao).toBe("venda_junto");
  });
  it("sobra dinheiro: diz quanto; conta recém-paga não vira sobra", () => {
    const c = cofre({ saldo: 1700 });
    expect(situacaoDoCofre(c, ler(c), 1500)).toEqual({ situacao: "sobrando", valor: 200 });
    const p = cofre({ saldo: 1700, marcas: [{ valor: 200, motivo: "pagou", saldo_antes: 1700, em: ha(1) }] });
    expect(situacaoDoCofre(p, ler(p), 1500).situacao).toBe("bate");
  });
  it("repor o que tinha saído não soma duas vezes no marcado", () => {
    expect(somarAoMarcado(1200, 1080, 120)).toBe(1200);
    expect(somarAoMarcado(1200, 1080, 200)).toBe(1280);
    expect(somarAoMarcado(1200, 1200, 80)).toBe(1280);
  });
});
