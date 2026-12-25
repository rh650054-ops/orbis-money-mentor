/* TEST BUILD ONLY: the chat of the make-believe clan. The team answers by itself a moment later. */
import { somaDias } from "../lib/semana";
import type { Chat } from "../types";
import { diaDaSemana, type Mundo, nomeDe } from "./mundo";

const relogio = (t: number) => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(t));
/** The make-believe day with the real time of the clock. */
const em = (dia: string, t: number | string) => `${dia}T${typeof t === "string" ? t : relogio(t)}-03:00`;
const META = 120;
const RESPOSTAS = ["Boa! Bora", "Tô chegando também", "Hoje o farol tá forte", "Fechou, conta comigo", "Vou ficar até as 18h", "Guarda um lugar pra mim aí"];
const FALAS = ["Quem vem pra orla hoje?", "Acabou o gelo aqui, alguém tem?", "Vendi 4 em 10 minutos!", "Tá chovendo aí?", "Bora fechar a meta juntos"];

export function conversa(m: Mundo) {
  if (!m.chat) {
    const tem = (id: string) => m.cla?.membros.some((x) => x.id === id), ontem = somaDias(m.hoje, -1);
    m.chat = tem("bia") && tem("teo") ? [
      { id: 1, quem: "bia", texto: "Fechei o dia, amanhã tem mais", em: em(ontem, "18:20:00") },
      { id: 2, quem: "teo", texto: "Boa! Que horas você chega na orla?", em: em(ontem, "18:24:00") },
      { id: 3, quem: "bia", texto: "8h. Quem chegar primeiro pega a sombra", em: em(ontem, "18:25:00") },
    ] : [];
  }
  return m.chat;
}
export function escrever(m: Mundo, quem: string, texto: string) {
  const l = conversa(m);
  l.push({ id: (l[l.length - 1]?.id ?? 0) + 1, quem, texto, em: em(m.hoje, Date.now()) });
}
/** Someone of the team writes: an answer to me, or a conversation of their own. */
export function timeEscreve(m: Mundo, responde = false): string | null {
  const l = conversa(m), gente = (m.cla?.membros ?? []).filter((x) => x.id !== "eu" && !m.bloqueados?.includes(x.id)), falas = responde ? RESPOSTAS : FALAS;
  const x = gente[l.length % gente.length];
  if (!x) return null;
  escrever(m, x.id, falas[l.length % falas.length]!);
  return nomeDe(x.id);
}

function avisos(m: Mundo): Chat["avisos"] {
  const c = m.cla!, de = somaDias(m.hoje, -6), l: Chat["avisos"] = [];
  for (const { id, entrou, em: quando } of c.membros) {
    if (m.bloqueados?.includes(id)) continue;
    if (quando && entrou >= de) l.push({ id: `entrou:${id}`, tipo: "entrou", nome: nomeDe(id), em: em(entrou, quando) });
    const porDia = new Map<string, number>();
    for (const v of m.vendas) {
      if (v.cla !== c.id || v.quem !== id || v.dia < de || v.dia > m.hoje || v.dia < entrou) continue;
      const antes = porDia.get(v.dia) ?? 0;
      porDia.set(v.dia, antes + v.valor);
      if (v.dia === m.hoje && antes === 0) l.push({ id: `saiu:${id}`, tipo: "saiu", nome: nomeDe(id), em: em(v.dia, v.em) });
      if (antes < META && antes + v.valor >= META) l.push({ id: `meta:${id}:${v.dia}`, tipo: "meta", nome: nomeDe(id), em: em(v.dia, v.em) });
    }
  }
  for (const s of c.semanas) if (somaDias(s, 7) >= de) l.push({ id: `semana:${s}`, tipo: "semana", nome: null, em: em(somaDias(s, 7), "06:00:00") });
  for (const d of [somaDias(m.hoje, -1), m.hoje]) {
    const n = diaDaSemana(d);
    if (c.membros.length >= 2 && (n === 5 || n === 6)) l.push({ id: `guerra:${d}`, tipo: n === 5 ? "vespera" : "guerra", nome: null, em: em(d, "07:00:00") });
  }
  return l;
}

type A = Partial<{ p_texto: string; p_ate: number; p_mensagem: number; p_user: string; p_bloquear: boolean }>;
/** `salvar` = saves the world and refreshes what is on screen. */
export const chatDoTeste = (mundo: () => Mundo, salvar: () => void): Record<string, (a: A) => unknown> => {
  const visiveis = () => conversa(mundo()).filter((x) => !mundo().bloqueados?.includes(x.quem));
  return {
    cla_chat: () => {
      const m = mundo(); if (!m.cla) return null;
      return { avisos: avisos(m), bloqueados: (m.bloqueados ?? []).map((id) => ({ user_id: id, nome: nomeDe(id) })),
        mensagens: visiveis().slice(-100).map((x) => { const d = !!m.denunciadas?.includes(x.id); return { id: x.id, user_id: x.quem, nome: nomeDe(x.quem), avatar: null, eu: x.quem === "eu", denunciada: d, texto: d ? "" : x.texto, em: x.em }; }) };
    },
    cla_chat_novas: () => visiveis().filter((x) => x.quem !== "eu" && x.id > (mundo().visto ?? 0)).length,
    cla_chat_visto: (a) => { mundo().visto = Math.max(mundo().visto ?? 0, a.p_ate ?? 0); },
    cla_chat_enviar: (a) => {
      escrever(mundo(), "eu", (a.p_texto ?? "").trim().slice(0, 200));
      const id = mundo().cla?.id;
      setTimeout(() => { const m = mundo() as Mundo | null; if (m?.cla && m.cla.id === id) { timeEscreve(m, true); salvar(); } }, 2200);
    },
    cla_chat_denunciar: (a) => { (mundo().denunciadas ??= []).push(a.p_mensagem!); },
    cla_chat_bloquear: (a) => { const l = (mundo().bloqueados ?? []).filter((x) => x !== a.p_user); mundo().bloqueados = a.p_bloquear === false ? l : [...l, a.p_user!]; },
    cla_denunciar_nome: () => null,
  };
};
