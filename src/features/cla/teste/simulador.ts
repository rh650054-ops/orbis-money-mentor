/* TEST BUILD ONLY: answers the same cla_* calls as the server, from the make-believe world (./mundo.ts), saved on
   this phone only. With the test off, nothing here is used and the app talks to the real clan. */
import { useSyncExternalStore } from "react";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { segundaDe, somaDias } from "../lib/semana";
import type { Brasao } from "../types";
import { chatDoTeste, timeEscreve } from "./conversa";
import { diaDaSemana, type Mundo, nomeDe, novoMundo, PESSOAS, RIVAIS, type Venda, viverDia } from "./mundo";

const CHAVE = "vant_cla_teste_v1";
let m: Mundo | null = (() => { try { return JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Mundo | null; } catch { return null; } })();
let versao = 0, relogio: ReturnType<typeof setInterval> | null = null;
const ouvintes = new Set<() => void>();
function salvar() {
  versao++;
  try { if (m) localStorage.setItem(CHAVE, JSON.stringify(m)); else localStorage.removeItem(CHAVE); } catch { /* private mode: the test lives in memory */ }
  ouvintes.forEach((f) => f());
}
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
/** Re-renders at every change of the test; the number is the version of the world. */
export const useTeste = () => useSyncExternalStore(assinar, () => versao);
export const testeLigado = () => !!m?.ligado;
/** The clan's "today": the make-believe day in the test, the real one otherwise. */
export const hojeDoCla = () => (m?.ligado ? m.hoje : getBrazilDate());
export const mundo = () => m;

const erro = (t: string): never => { throw new Error(t); };
const meu = () => m?.cla ?? erro("clã: você não está em um clã");
const soma = (l: Venda[]) => l.reduce((t, v) => t + v.valor, 0);
/** my clan's sales, only while each one was a member, never from a day that has not come */
function vendasDoMeu(de: string, ate: string) {
  const c = m!.cla;
  return c ? m!.vendas.filter((v) => v.cla === c.id && v.dia >= de && v.dia <= ate && v.dia <= m!.hoje && c.membros.some((x) => x.id === v.quem && x.entrou <= v.dia)) : [];
}
function placar(de: string, ate: string) {
  const c = m!.cla, l = RIVAIS.map((r) => ({ cla_id: r.id, nome: r.nome, brasao: r.brasao, nivel: r.nivel, membros: r.membros, meu: false, v: m!.vendas.filter((v) => v.cla === r.id && v.dia >= de && v.dia <= ate && v.dia <= m!.hoje) }));
  if (c && c.membros.length >= 2) l.unshift({ cla_id: c.id, nome: c.nome, brasao: c.brasao, nivel: nivel(), membros: c.membros.length, meu: true, v: vendasDoMeu(de, ate) });
  const linhas = l.map(({ v, ...x }) => ({ ...x, total: soma(v), hoje: soma(v.filter((y) => y.dia === m!.hoje)) }));
  const antes = [...linhas].sort((a, z) => z.total - z.hoje - (a.total - a.hoje)).map((x) => x.cla_id);
  return linhas.sort((a, z) => z.total - a.total).map((x, i) => ({ ...x, posicao: i + 1, ontem: antes.indexOf(x.cla_id) + 1 }));
}
const nivel = () => { const n = m!.cla?.semanas.length ?? 0; return n >= 12 ? 4 : n >= 8 ? 3 : n >= 4 ? 2 : 1; };
function pacto(seg: string) {
  const c = meu();
  return [0, 1, 2, 3, 4].map((i) => {
    const dia = somaDias(seg, i), gente = c.membros.filter((x) => x.entrou <= dia), votos = gente.filter((x) => m!.votos[seg]?.[x.id]?.includes(i + 1)).length;
    return { dia, votos, membros: gente.length, no_pacto: gente.length >= 2 && votos * 2 > gente.length };
  });
}
function cumpriu(seg: string) {
  const dias = pacto(seg).filter((d) => d.no_pacto), v = vendasDoMeu(seg, somaDias(seg, 4));
  return dias.length > 0 && meu().membros.every((x) => new Set(v.filter((y) => y.quem === x.id).map((y) => y.dia)).size >= dias.filter((d) => d.dia >= x.entrou).length);
}
const sabado = () => somaDias(segundaDe(m!.hoje), 5);
const fase = () => { const n = diaDaSemana(m!.hoje); return n === 7 ? "fim" as const : n === 6 ? "vivo" as const : n === 5 ? "vespera" as const : "espera" as const; };

type A = Partial<{ p_nome: string; p_brasao: Brasao; p_user: string; p_semana: string; p_dias: number[]; p_busca: string }>;
const nomeOk = (n = "") => { const t = n.trim().replace(/\s+/g, " "); if (t.length < 3) erro("nome: use pelo menos 3 letras"); if (t.length > 18) erro("nome: use até 18 letras"); if (RIVAIS.some((r) => r.nome.toLowerCase() === t.toLowerCase())) erro("nome: já existe um clã com esse nome"); return t; };
const FN: Record<string, (a: A) => unknown> = {
  ...chatDoTeste(() => m!, () => salvar()),
  cla_estado: () => { const c = m!.cla; return { pode_criar: true, aviso: null, convites: [], cla: c && { id: c.id, nome: c.nome, brasao: c.brasao, nivel: nivel(), sou_capitao: c.capitao === "eu", membros: c.membros.length, na_rua: new Set(vendasDoMeu(m!.hoje, m!.hoje).map((v) => v.quem)).size } }; },
  cla_painel: (a) => {
    const c = m!.cla; if (!c) return null;
    const seg = segundaDe(a.p_semana ?? m!.hoje), v = vendasDoMeu(seg, somaDias(seg, 5)), hj = vendasDoMeu(m!.hoje, m!.hoje);
    return { hoje: m!.hoje, semana: seg, total: soma(v), meu_hoje: soma(hj.filter((x) => x.quem === "eu")), dias: pacto(seg),
      cla: { id: c.id, nome: c.nome, brasao: c.brasao, nivel: nivel(), codigo: "teste", sou_capitao: c.capitao === "eu", semanas: c.semanas.length },
      chamados: c.chamados.map((id) => ({ user_id: id, nome: nomeDe(id), avatar: null })),
      membros: c.membros.map(({ id, entrou }) => {
        const dele = hj.filter((x) => x.quem === id);
        return { user_id: id, nome: nomeDe(id), avatar: null, eu: id === "eu", capitao: c.capitao === id, entrou_em: entrou, votou: m!.votos[seg]?.[id] ?? null, vendeu: [...new Set(v.filter((x) => x.quem === id).map((x) => x.dia))],
          na_rua: dele.length > 0, desde: null, ultima_venda: dele.length ? new Date(Math.max(...dele.map((x) => x.em))).toISOString() : null, avisado: m!.avisados.includes(`${m!.hoje}:${id}`) };
      }) };
  },
  cla_ranking: () => placar(`${m!.hoje.slice(0, 7)}-01`, m!.hoje),
  cla_missoes: () => {
    const c = m!.cla; if (!c) return null;
    const ini = `${m!.hoje.slice(0, 7)}-01`, v = vendasDoMeu(ini, m!.hoje), dias = [...new Set(v.map((x) => x.dia))].sort();
    const naRua = (d: string) => new Set(v.filter((x) => x.dia === d).map((x) => x.quem)).size, gente = (d: string) => c.membros.filter((x) => x.entrou <= d).length;
    return { todos_na_rua: dias.find((d) => gente(d) >= 2 && naRua(d) === gente(d)) ?? null, pactos: c.semanas.filter((s) => somaDias(s, 4) >= ini).length, dias_rua: new Set(v.map((x) => x.quem + x.dia)).size, dias_meta: c.membros.length * 8 };
  },
  cla_guerra: () => ({ fase: fase(), sabado: sabado(), clas: placar(sabado(), sabado()) }),
  cla_ao_vivo: () => {
    const hj = vendasDoMeu(m!.hoje, m!.hoje);
    return (m!.cla?.membros ?? []).map(({ id }) => ({ user_id: id, nome: nomeDe(id), avatar: null, eu: id === "eu", na_rua: hj.some((v) => v.quem === id), total: soma(hj.filter((v) => v.quem === id)) }));
  },
  cla_sugestoes: (a) => PESSOAS.filter((p) => p.id !== "eu" && !m!.cla?.membros.some((x) => x.id === p.id) && p.nome.toLowerCase().includes((a.p_busca ?? "").toLowerCase())).map((p, i) => ({ user_id: p.id, nome: p.nome, avatar: null, dias: 19 - i * 2 })),
  cla_por_codigo: () => null,
  cla_criar: (a) => { m!.cla = { ...novoMundo(m!.hoje, { nome: nomeOk(a.p_nome), brasao: a.p_brasao! }, false).cla! }; m!.votos = {}; return m!.cla.id; },
  cla_editar: (a) => { Object.assign(meu(), { nome: nomeOk(a.p_nome), brasao: a.p_brasao }); },
  // in the test, whoever is called accepts in 3 seconds
  cla_convidar: (a) => { const c = meu(), id = a.p_user!; if (!c.chamados.includes(id)) c.chamados.push(id); setTimeout(() => { if (m?.cla?.id === c.id && c.chamados.includes(id)) entrarGente(id); }, 3000); },
  cla_sair: () => { m!.cla = null; },
  cla_remover: (a) => { const c = meu(); c.membros = c.membros.filter((x) => x.id !== a.p_user); },
  // the others answer right after me, so the week closes in front of whoever is testing
  cla_votar: (a) => {
    const s = a.p_semana!, antes = m!.votos[s]?.eu ?? [];
    m!.votos[s] = { ...m!.votos[s], eu: [1, 2, 3, 4, 5].filter((n) => (somaDias(s, n - 1) <= m!.hoje ? antes : a.p_dias!).includes(n)) };
    setTimeout(() => timeVota(s), 1500);
  },
  cla_cutucar: (a) => { m!.avisados.push(`${m!.hoje}:${a.p_user}`); setTimeout(() => vender(a.p_user!, 30), 2500); },
};
const ESCRITA = /criar|editar|convidar|sair|remover|votar|cutucar|enviar|visto|denunciar|bloquear/;
export async function simular(fn: string, a: Record<string, unknown> = {}): Promise<{ data: unknown; error: { message: string } | null }> {
  await new Promise((r) => setTimeout(r, 60));
  try { const data = structuredClone(FN[fn]?.(a as A) ?? null); if (ESCRITA.test(fn)) salvar(); return { data, error: null }; }
  catch (e) { return { data: null, error: { message: (e as Error).message } }; }
}

// ---- the controls
export function comecarTeste(base: { nome: string; brasao: Brasao } | null, time: boolean) { automatico(false); m = novoMundo(m?.ligado ? m.hoje : getBrazilDate(), base, time); salvar(); }
export function sairDoTeste() { automatico(false); m = null; salvar(); }
export function entrarGente(id?: string) {
  const c = m?.cla, quem = id ?? PESSOAS.find((p) => !c?.membros.some((x) => x.id === p.id))?.id;
  if (!c || !quem || c.membros.length >= 8 || c.membros.some((x) => x.id === quem)) return null;
  c.chamados = c.chamados.filter((x) => x !== quem); c.membros.push({ id: quem, entrou: m!.hoje, em: Date.now() }); salvar();
  return nomeDe(quem);
}
export function timeVota(seg?: string) {
  if (!m?.cla) return;
  const s = seg ?? (diaDaSemana(m.hoje) >= 5 ? somaDias(segundaDe(m.hoje), 7) : segundaDe(m.hoje));
  m.votos[s] = { ...Object.fromEntries(m.cla.membros.filter((x) => x.id !== "eu").map(({ id }) => [id, PESSOAS.find((p) => p.id === id)!.dias.filter((n) => somaDias(s, n - 1) > m!.hoje)])), ...m.votos[s] };
  salvar();
}
/** `quem`: a member of my clan, or the id of a rival clan. */
export function vender(quem: string, valor: number) {
  if (!m) return;
  const rival = RIVAIS.some((r) => r.id === quem);
  if (!rival && !m.cla?.membros.some((x) => x.id === quem)) return;
  m.vendas.push({ cla: rival ? quem : m.cla!.id, quem, dia: m.hoje, valor, em: Date.now() }); salvar();
}
const um = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
export function timeVende() { const x = um((m?.cla?.membros ?? []).filter((y) => y.id !== "eu")); if (x) vender(x.id, um([20, 30, 40, 50])!); return x ? nomeDe(x.id) : null; }
export function alguemEscreve() { const q = m && timeEscreve(m); if (q) salvar(); return q; }
export function rivalVende() { const x = um(RIVAIS)!; vender(x.id, um([20, 40, 60, 80])!); return x.nome; }
export const estaAutomatico = () => relogio !== null;
/** Everybody sells by themselves, one sale at a time, until the day changes or the button is pressed again.
 *  On a common day only my clan sells, so the list of the Foco moves. */
export function automatico(ligar: boolean) {
  if (relogio) clearInterval(relogio);
  relogio = ligar ? setInterval(() => { if (document.hidden) return; const guerra = !!m && diaDaSemana(m.hoje) === 6; if (Math.random() < (guerra ? 0.17 : 0.4)) { if (!timeVende()) rivalVende(); } else if (guerra) rivalVende(); }, 1100) : null;
  versao++; ouvintes.forEach((f) => f());
}
/** Moves on to the next 1 = Monday .. 7 = Sunday. The days in between happen; on a Monday the week before is closed. */
export function irPara(n?: number) {
  if (!m) return;
  automatico(false);
  do {
    const ontem = m.hoje;
    viverDia(m, ontem);
    m.hoje = somaDias(ontem, 1);
    if (m.cla && diaDaSemana(m.hoje) === 1 && m.cla.membros.length >= 2) { const s = somaDias(m.hoje, -7); if (cumpriu(s) && !m.cla.semanas.includes(s)) m.cla.semanas.push(s); }
  } while (n && diaDaSemana(m.hoje) !== n);
  salvar();
}
export function alguemFalta(v: boolean) { if (m) { m.faltoso = v; salvar(); } }
