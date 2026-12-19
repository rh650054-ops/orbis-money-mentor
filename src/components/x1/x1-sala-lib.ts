/* ============================================================
   SALA DE COMPETIÇÃO (X1 em grupo) — Rick + Mohamed, 02/10/2026.
   Tipos, chamadas ao banco e a conta do pote. Tudo em RPC (Supabase).
   Regras (iguais às do banco — x1_sala_settle_due):
     • 2 a 8 lutadores, aposta igual pra todos (ou honra)
     • pote = apostas − 10% da casa
     • 2 lutadores: vencedor leva tudo · 3+: 1º 70%, 2º 30%
     • empate numa colocação divide a parte
     • entra até 18h, sai (com devolução) até 12h; menos de 2 à meia-noite
       cancela e devolve
   Lib única da Sala (A + B unificadas em 02/10/2026 — a antiga sala-lib.ts
   da versão B foi absorvida aqui). O placar são as vendas do DEFCON do dia.
   ============================================================ */
import { supabase } from "@/integrations/supabase/client";
import { x1SoPontos, apostaVisivel } from "@/shared/lib/x1-loja";
import { erroBonito } from "./x1-lib";
import { urlPublica } from "@/shared/lib/platform";

export const SALA_VAGAS = [2, 3, 4, 5, 6, 8];
export const SALA_APOSTAS = [0, 10, 20, 50];
export const SALA_HORA_ENTRADA = 18;
export const SALA_HORA_SAIDA = 12;

/** Hora atual em Brasília (0..23). O banco usa a mesma régua (x1_sala_agora_brt). */
export const horaBRT = () => new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })).getHours();
/** Ainda dá pra abrir sala / entrar numa sala hoje (até 18h). */
export const aindaEntra = () => horaBRT() < SALA_HORA_ENTRADA;
/** Ainda dá pra sair com a aposta de volta (até 12h). */
export const aindaSai = () => horaBRT() < SALA_HORA_SAIDA;

/** Quanto sai pra cada colocação com `n` lutadores e aposta `aposta`. */
export function divisaoPote(aposta: number, n: number): { pote: number; casa: number; primeiro: number; segundo: number } {
  const bruto = Math.max(0, aposta) * Math.max(0, n);
  const casa = Math.round(bruto * 0.1 * 100) / 100;
  const liquido = bruto - casa;
  if (n <= 2) return { pote: liquido, casa, primeiro: liquido, segundo: 0 };
  const primeiro = Math.round(liquido * 0.7 * 100) / 100;
  return { pote: liquido, casa, primeiro, segundo: Math.round((liquido - primeiro) * 100) / 100 };
}

export interface SalaResumo {
  id: string; dono: string; nome: string; stakes_amount: number; vagas: number; status: string; created_at: string;
  dentro: number; meu_status: "dentro" | "convidado" | "saiu" | "recusou" | null; convidado_por_nome: string | null;
  dono_nome: string; dono_avatar: string | null; lider_id: string | null; lider_nome: string | null; lider_total: number;
  minha_posicao: number | null; meu_total: number | null; rostos: { nome: string; avatar: string | null }[];
}

export interface SalaLutador {
  user_id: string; status: "dentro" | "convidado" | "saiu" | "recusou"; nome: string; avatar: string | null; patente: string;
  total: number; posicao: number | null; premio: number; convidado_por: string | null;
}
export interface Sala {
  id: string; dono: string; nome: string; scheduled_date: string; stakes_amount: number; vagas: number; status: string;
  /** what the room really locks (the store build shows stakes_amount = 0) */
  apostaReal: number;
  pote: number; fee_amount: number; result_notes: string | null; created_at: string; lutadores: SalaLutador[];
}

const num = (v: unknown) => Number(v) || 0;

export async function carregarSalasHoje(): Promise<SalaResumo[]> {
  const { data, error } = await (supabase as any).rpc("x1_salas_hoje");
  if (error) throw new Error(erroBonito(error.message));
  return ((data as any[]) || []).map((s) => ({
    ...s, stakes_amount: apostaVisivel(num(s.stakes_amount)), vagas: num(s.vagas), dentro: num(s.dentro), lider_total: num(s.lider_total),
    meu_total: s.meu_total == null ? null : num(s.meu_total), minha_posicao: s.minha_posicao == null ? null : num(s.minha_posicao),
    rostos: Array.isArray(s.rostos) ? s.rostos : [],
  })) as SalaResumo[];
}

export async function carregarSala(id: string): Promise<Sala | null> {
  const { data, error } = await (supabase as any).rpc("x1_sala", { p_id: id });
  // erro de rede/permissão vira mensagem; "não existe" é só quando o banco não devolve linha
  if (error) throw new Error(erroBonito(error.message));
  const rows = (data as any[]) || [];
  if (rows.length === 0) return null;
  const r0 = rows[0];
  const lutadores: SalaLutador[] = rows.map((r) => ({
    user_id: r.user_id, status: r.p_status, nome: r.p_nome || "Vendedor", avatar: r.p_avatar || null, patente: r.p_patente || "NOVATO",
    total: num(r.p_total), posicao: r.p_posicao == null ? null : num(r.p_posicao), premio: num(r.p_premio), convidado_por: r.convidado_por || null,
  }));
  return {
    id: r0.id, dono: r0.dono, nome: r0.nome, scheduled_date: r0.scheduled_date, stakes_amount: apostaVisivel(num(r0.stakes_amount)), vagas: num(r0.vagas),
    apostaReal: num(r0.stakes_amount), status: r0.status, pote: apostaVisivel(num(r0.pote)), fee_amount: num(r0.fee_amount), result_notes: r0.result_notes, created_at: r0.created_at, lutadores,
  };
}

export async function carregarGolpesSala(id: string): Promise<{ user_id: string; amount: number; created_at: string }[]> {
  const { data } = await (supabase as any).rpc("x1_sala_golpes", { p_id: id });
  return ((data as any[]) || []).map((g) => ({ ...g, amount: num(g.amount) }));
}

async function chamar<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (supabase as any).rpc(fn, args);
  if (error) throw new Error(erroBonito(error.message));
  return data as T;
}
export const criarSala = (o: { nome: string; aposta: number; vagas: number; convidados: string[] }) =>
  chamar<string>("x1_sala_criar", { p_nome: o.nome, p_stakes: o.aposta, p_vagas: o.vagas, p_convidados: o.convidados });
export const entrarSala = (id: string) => chamar<null>("x1_sala_entrar", { p_id: id });
export const sairSala = (id: string) => chamar<null>("x1_sala_sair", { p_id: id });
export const convidarSala = (id: string, ids: string[]) => chamar<number>("x1_sala_convidar", { p_id: id, p_convidados: ids });

/** Colocação: ordena por total e dá a mesma posição pra empate (igual ao rank() do banco).
 *  Sala fechada: vale a posição gravada pelo banco (p_posicao), que é a oficial do prêmio. */
export function ordenarPlacar(lutadores: SalaLutador[]): (SalaLutador & { pos: number })[] {
  const dentro = lutadores.filter((l) => l.status === "dentro").sort((a, b) => b.total - a.total);
  let pos = 0, ultimo = Number.NaN;
  return dentro.map((l, i) => { if (l.total !== ultimo) { pos = i + 1; ultimo = l.total; } return { ...l, pos: l.posicao ?? pos }; });
}

export const linkSala = (id: string) => urlPublica(`/x1/sala/${id}`);

/* ---------------- X1 DE TIMES (Rick, 19/12/2026) ----------------
   Sala "Por times": ex.: SP x RJ x MG, 2 em cada. O time pontua a SOMA do que
   os integrantes venderam no DEFCON do dia; o nome do time pode ser editado
   (pelo dono da sala ou por quem está no time). Só pontos, sem aposta.
   Mesmas regras do banco: x1_sala_criar_times / x1_sala_entrar_time. */
export const TIMES_QTD = [2, 3, 4];
export const TIMES_POR_TIME = [1, 2, 3, 4];
export const SALA_MAX = 8;

export interface SalaTime {
  id: string; nome: string; ordem: number; porTime: number; total: number; posicao: number;
  dentro: string[]; convidados: string[];
}

/** Dá pra montar `n` times de `porTime`? A sala inteira vai até 8 pessoas. */
export const combinacaoValida = (n: number, porTime: number) => n >= 2 && n <= 4 && porTime >= 1 && porTime <= 4 && n * porTime <= SALA_MAX;
/** Nome padrão do time `i` (0-based) quando o campo fica vazio. */
export const nomePadraoTime = (i: number) => `Time ${i + 1}`;
/** Configuração dos times na hora de abrir a sala (ativo = pra qual time vai quem você chama agora). */
export interface TimesCfg { n: number; porTime: number; nomes: string[]; meu: number; ativo: number }
export const TIMES_CFG_INICIAL: TimesCfg = { n: 2, porTime: 2, nomes: ["", "", "", ""], meu: 0, ativo: 0 };
export const nomeDoTime = (cfg: TimesCfg, i: number) => cfg.nomes[i]?.trim() || nomePadraoTime(i);
/** Vagas livres num time. */
export const vagasNoTime = (t: SalaTime) => Math.max(0, t.porTime - t.dentro.length);
/** Time em que a pessoa está (dentro) ou foi chamada. */
export const timeDaPessoa = (times: SalaTime[], userId: string | undefined) =>
  userId ? times.find((t) => t.dentro.includes(userId) || t.convidados.includes(userId)) ?? null : null;
/** Ordem do placar: maior soma primeiro; empate fica na ordem de criação. */
export const ordenarTimes = (times: SalaTime[]) => [...times].sort((a, b) => b.total - a.total || a.ordem - b.ordem);
/** Quantos a pessoa já chamou pra cada time, contando o dono no time dele. */
export function ocupacaoTimes(n: number, meuTime: number, timeDe: Record<string, number>): number[] {
  const usados: number[] = Array.from({ length: n }, (_, i) => (i === meuTime ? 1 : 0));
  for (const t of Object.values(timeDe)) if (t >= 0 && t < n) usados[t] = (usados[t] ?? 0) + 1;
  return usados;
}

export async function carregarTimesSala(id: string): Promise<SalaTime[]> {
  const { data, error } = await (supabase as any).rpc("x1_sala_times", { p_id: id });
  if (error) throw new Error(erroBonito(error.message));
  return ((data as any[]) || []).map((t) => ({
    id: t.time_id, nome: t.nome, ordem: num(t.ordem), porTime: num(t.por_time) || 1, total: num(t.total), posicao: num(t.posicao) || 1,
    dentro: Array.isArray(t.dentro) ? t.dentro : [], convidados: Array.isArray(t.convidados) ? t.convidados : [],
  }));
}
export const criarSalaTimes = (o: { nome: string; times: string[]; porTime: number; meuTime: number; convites: { user_id: string; time: number }[] }) =>
  chamar<string>("x1_sala_criar_times", { p_nome: o.nome, p_times: o.times, p_por_time: o.porTime, p_meu_time: o.meuTime + 1, p_convites: o.convites.map((c) => ({ user_id: c.user_id, time: c.time + 1 })) });
export const entrarSalaTime = (id: string, timeId: string | null) => chamar<null>("x1_sala_entrar_time", { p_id: id, p_time: timeId });
export const renomearTime = (timeId: string, nome: string) => chamar<null>("x1_sala_time_renomear", { p_time: timeId, p_nome: nome });

const LIGACOES = new Set(["de", "do", "da", "dos", "das", "e"]);
/** Sigla do time a partir do nome: "São Paulo" → SP, "Rio de Janeiro" → RJ, "Porto Alegre" → PA,
 *  "Bahia" → BAH, "RJ" → RJ. Até 3 letras, sem acento. */
export function siglaTime(nome: string): string {
  const limpo = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, " ").trim();
  if (!limpo) return "?";
  if (limpo.length <= 3 && !limpo.includes(" ")) return limpo.toUpperCase();
  const palavras = limpo.split(/\s+/).filter((p) => !LIGACOES.has(p.toLowerCase()));
  if (palavras.length >= 2) return palavras.slice(0, 3).map((p) => p[0]).join("").toUpperCase();
  return (palavras[0] ?? limpo).slice(0, 3).toUpperCase();
}
