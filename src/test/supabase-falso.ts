/* An in-memory stand-in for the Supabase client, with invented data: enough of the query builder and of the
   functions for the REAL Finanças page to run in a test (and in the clickable preview) without any network.
   The vault functions mirror supabase/migrations/20270101120000_cofre_mes_blindado.sql. */
import type { Cofre, Marca, TipoCofre } from "@/features/cofre/types";

export type Linha = Record<string, unknown>;
type Resposta = { data: unknown; error: { message: string } | null };
export const EU = "00000000-0000-4000-8000-000000000001";
const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
export const emDias = (n: number) => ymd(new Date(Date.now() + n * 86400_000));
const agora = () => new Date().toISOString();

export interface Mundo {
  tabelas: Record<string, Linha[]>;
  bancos: { id: string; nome: string; papel: "trabalho" | "pessoal"; status: string; saldo: number | null; caixinhas: number[]; lido: string }[];
  cofre: { tipo: TipoCofre; conexao: string | null; falta_vista: number; saldo_visto: number | null; marcas: Marca[] } | null;
  /** false = a database without the vault functions, as production is today */
  temCofre: boolean;
  /** functions only one test (or one preview) needs; they win over the ones below */
  funcoes: Record<string, (a: Linha) => unknown>;
}

export function mundoNovo(): Mundo {
  const conta = (id: string, name: string, amount: number, saved_amount: number, dias: number): Linha => ({
    id, user_id: EU, name, amount, saved_amount, due_date: emDias(dias), paid: false, recurring: true, payment_code: null, file_path: null,
    is_credit_card: false, installments: null, risco: "medio", paid_cycle: null, duration_months: null, cycles_paid: 0,
    plano_quitacao_dias: null, plano_quitacao_ate: null, pago_pelo_banco: null, created_at: agora(),
  });
  return {
    tabelas: {
      planned_bills: [conta("luz", "Luz", 180, 180, 9), conta("aluguel", "Aluguel", 1400, 900, 14), conta("internet", "Cartão da loja", 980, 120, 24)],
      financial_goals: [{ id: "moto", user_id: EU, name: "Entrada da moto", target_amount: 2000, current_amount: 300, deadline: emDias(90), status: "active", icon: "🎯", percentual_distribuicao: 0, prazo: "medio", created_at: agora() }],
      profiles: [{ user_id: EU, nickname: "Rick", working_days: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"], weekly_work_days: 7, metas_modo: "sobra" }],
      financas_guardar_dia: [], financas_dias: [], daily_sales: [], expenses: [], extrato_categorias: [], bank_connections: [],
    },
    bancos: [
      { id: "azul", nome: "Banco Azul", papel: "trabalho", status: "UPDATED", saldo: 2310, caixinhas: [200, 150], lido: agora() },
      { id: "verde", nome: "Banco Verde", papel: "pessoal", status: "UPDATED", saldo: 1500, caixinhas: [], lido: agora() },
    ],
    cofre: null,
    temCofre: true,
    funcoes: {},
  };
}

export const mundo: { atual: Mundo } = { atual: mundoNovo() };
export const gravacoes: { tabela: string; acao: string; dados: Linha }[] = [];

const saldoDe = (tipo: TipoCofre, id: string | null): number | null => {
  const b = mundo.atual.bancos.find((x) => x.id === id);
  if (!b || tipo === "nenhum") return null;
  return tipo === "conta" ? b.saldo : b.caixinhas.reduce((s, v) => s + v, 0);
};
function lerCofreFalso(): Cofre | null {
  const f = mundo.atual.cofre;
  if (!f) return null;
  const b = mundo.atual.bancos.find((x) => x.id === f.conexao) ?? null;
  return { ...f, banco: b?.nome ?? null, status: b?.status ?? null, ativo: f.tipo !== "nenhum" && !!b, recebe_venda: f.tipo === "conta" && b?.papel === "trabalho", saldo: saldoDe(f.tipo, f.conexao), lido_em: b?.lido ?? null };
}

const mes = () => `${ymd(new Date()).slice(0, 7)}-01`;
const RPC: Record<string, (a: Linha) => unknown> = {
  vant_acesso: () => ({ plano: "pro", recursos_pro: true }),
  financas_home: () => {
    const b = mundo.atual.bancos;
    const total = b.reduce((s, x) => s + (x.saldo ?? 0), 0);
    return { tem_banco: b.length > 0, tem_saldo: true, saldo: total, bancos: b.map((x) => ({ banco: x.nome, saldo: x.saldo })), atualizado: agora(), fixas_mes: 2560, folego_dias: 30,
      entrou: 4180, saiu: 3460, sobrou: 720, alerta: null, causas: null, piloto: { lancamentos: 96, conferir: 0 }, precisa_papel: false, saldo_trabalho: 2310, saldo_pessoal: 1500,
      contas: b.map((x) => ({ id: x.id, banco: x.nome, papel: x.papel, saldo: x.saldo })) };
  },
  open_finance_contas: () => mundo.atual.bancos.map((b) => ({ id: b.id, banco: b.nome, logo: null, papel: b.papel, saldo: b.saldo, sugestao: null, motivo: null, entradas_30d: 0, pode_trocar: true, troca_liberada_em: null, conta_venda: b.papel === "trabalho", papel_auto: false })),
  open_finance_caixinhas: () => mundo.atual.bancos.flatMap((b) => b.caixinhas.map((saldo, i) => ({ id: `${b.id}-${i}`, banco: b.nome, nome: "CDB", tipo: "CDB", saldo, reserva: false, atualizado_em: b.lido }))),
  orbis_pro_status: () => [{ pro: true, origem: "pro", bancos: 2, verificado: true }],
  mp_status: () => [],
  extrato_meses: () => [{ mes: mes() }],
  extrato_lista: () => [],
  extrato_resumo: (a) => (String(a.p_mes).slice(0, 7) !== mes().slice(0, 7) ? null : {
    mes: mes(), saiu: 3460, entrou: 4180, lancamentos: 96, bancos: ["Banco Azul", "Banco Verde"], corre: 2400, pessoal: 1060, nao_identificados: 0, perguntas: 0,
    entre_contas: { saiu: 0, entrou: 0, qtd: 0, pares: 0 },
    contas: [{ banco: "Banco Azul", uso: "vendas", saiu: 3310, entrou: 3540, qtd: 80 }, { banco: "Banco Verde", uso: "pessoal", saiu: 150, entrou: 640, qtd: 16 }],
    categorias: [{ categoria: "mercadoria", rotulo: "Mercadoria", esfera: "corre", total: 2400, qtd: 40, pct: 69, anterior: 2300 }, { categoria: "mercado", rotulo: "Mercado", esfera: "pessoal", total: 1060, qtd: 22, pct: 31, anterior: 1000 }],
  }),
  financas_rastreador: () => ({ tem_dados: false, mes: mes(), corrente: true, dia: 1, dias_mes: 31 }),
  analise_revisar: () => ({ pendentes: [], total_pendentes: 0, organizados: 96, perguntas: 0 }),
  financas_cofre: lerCofreFalso,
  financas_cofre_escolher: (a) => {
    const tipo = a.p_tipo as TipoCofre, conexao = tipo === "nenhum" ? null : String(a.p_conexao);
    const f = mundo.atual.cofre;
    if (f?.tipo !== tipo || f.conexao !== conexao) mundo.atual.cofre = { tipo, conexao, falta_vista: 0, saldo_visto: saldoDe(tipo, conexao), marcas: [] };
    return lerCofreFalso();
  },
  financas_cofre_marcar: (a) => {
    const f = mundo.atual.cofre;
    if (f && f.tipo !== "nenhum" && Number(a.p_valor)) f.marcas = [...f.marcas, { valor: Number(a.p_valor), motivo: a.p_motivo as Marca["motivo"], saldo_antes: saldoDe(f.tipo, f.conexao), em: agora() }];
    return lerCofreFalso();
  },
  financas_cofre_ciente: (a) => {
    const f = mundo.atual.cofre;
    if (f) { f.falta_vista = Math.max(0, Number(a.p_falta)); f.saldo_visto = a.p_saldo as number | null; }
    return lerCofreFalso();
  },
};

class Consulta implements PromiseLike<Resposta> {
  private filtros: ((l: Linha) => boolean)[] = [];
  private acao: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private dados: Linha[] = [];
  private uma = false;
  constructor(private tabela: string) {}
  select() { return this; }
  order() { return this; }
  limit() { return this; }
  range() { return this; }
  or() { return this; }
  not() { return this; }
  is() { return this; }
  ilike() { return this; }
  eq(c: string, v: unknown) { this.filtros.push((l) => l[c] === v || !(c in l)); return this; }
  neq(c: string, v: unknown) { this.filtros.push((l) => l[c] !== v); return this; }
  in(c: string, v: unknown[]) { this.filtros.push((l) => v.includes(l[c])); return this; }
  gte(c: string, v: string) { this.filtros.push((l) => String(l[c]) >= v); return this; }
  gt(c: string, v: string) { this.filtros.push((l) => String(l[c]) > v); return this; }
  lte(c: string, v: string) { this.filtros.push((l) => String(l[c]) <= v); return this; }
  lt(c: string, v: string) { this.filtros.push((l) => String(l[c]) < v); return this; }
  insert(d: Linha | Linha[]) { this.acao = "insert"; this.dados = [d].flat(); return this; }
  update(d: Linha) { this.acao = "update"; this.dados = [d]; return this; }
  upsert(d: Linha | Linha[]) { this.acao = "upsert"; this.dados = [d].flat(); return this; }
  delete() { this.acao = "delete"; return this; }
  single() { this.uma = true; return this; }
  maybeSingle() { this.uma = true; return this; }
  private rodar(): Resposta {
    if (this.tabela === "bank_connections") {
      mundo.atual.tabelas.bank_connections = mundo.atual.bancos.map((b) => ({ id: b.id, user_id: EU, item_id: b.id, institution_name: b.nome, institution_logo: null, status: b.status, last_synced_at: b.lido, created_at: b.lido, papel: b.papel, leitura_ok_em: b.lido, pausado_em: null }));
    }
    const t = (mundo.atual.tabelas[this.tabela] ??= []);
    const bate = (l: Linha) => this.filtros.every((f) => f(l));
    let r: Linha[] = [];
    if (this.acao !== "select") for (const dados of this.dados.length ? this.dados : [{}]) gravacoes.push({ tabela: this.tabela, acao: this.acao, dados });
    if (this.acao === "select") r = t.filter(bate).map((l) => ({ ...l }));
    else if (this.acao === "update") { for (const l of t) if (bate(l)) { Object.assign(l, this.dados[0]); r.push({ ...l }); } }
    else if (this.acao === "delete") { r = t.filter(bate); mundo.atual.tabelas[this.tabela] = t.filter((l) => !bate(l)); }
    else for (const d of this.dados) {
      const chave = "dia" in d ? "dia" : "data" in d ? "data" : "id";
      const ja = this.acao === "upsert" ? t.find((l) => l[chave] === d[chave]) : undefined;
      const padrao = this.tabela === "financas_guardar_dia" ? { alvo: 0, guardado: 0, ultimo_guardei: null, salvo_em: null } : { id: crypto.randomUUID() };
      if (ja) { Object.assign(ja, d); r.push({ ...ja }); } else { const novo = { ...padrao, ...d }; t.push(novo); r.push({ ...novo }); }
    }
    return { data: this.uma ? r[0] ?? null : r, error: null };
  }
  then<A = Resposta, B = never>(ok?: ((v: Resposta) => A | PromiseLike<A>) | null, erro?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.rodar()).then(ok, erro);
  }
}

const usuario = { id: EU, email: "teste@exemplo.com", created_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, aud: "authenticated" };
const sessao = { user: usuario, access_token: "falso" };
const canal = { on: () => canal, subscribe: () => canal, unsubscribe: () => undefined };
export const supabase = {
  from: (t: string) => new Consulta(t),
  rpc: async (nome: string, args: Linha = {}): Promise<Resposta> => {
    const f = mundo.atual.funcoes[nome] ?? RPC[nome];
    if (!f || (nome.startsWith("financas_cofre") && !mundo.atual.temCofre)) return { data: null, error: { message: `Could not find the function public.${nome}` } };
    return { data: structuredClone(f(args)), error: null };
  },
  auth: {
    getSession: async () => ({ data: { session: sessao }, error: null }),
    getUser: async () => ({ data: { user: usuario }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    signOut: async () => ({ error: null }),
  },
  channel: () => canal,
  removeChannel: () => undefined,
  functions: { invoke: async () => ({ data: null, error: { message: "sem rede no teste" } }) },
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
};
export const VANT_CLIENTE = "teste";
