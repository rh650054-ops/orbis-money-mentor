/* The conversation as it shows on screen: messages and game notices in one line of time, split by day. */
import type { Chat, Mensagem } from "../types";
import { somaDias } from "./semana";

const AVISO: Record<string, (nome: string) => string> = {
  saiu: (n) => `${n} saiu pra vender`,
  meta: (n) => `${n} bateu a meta do dia`,
  entrou: (n) => `${n} entrou no clã`,
  semana: () => "O clã cumpriu o foco da semana",
  vespera: () => "A guerra começa amanhã",
  guerra: () => "A guerra começou: vale o que vender hoje",
};
export type ItemChat =
  | { tipo: "dia"; id: string; texto: string }
  | { tipo: "aviso"; id: string; aviso: string; texto: string }
  | { tipo: "msg"; id: string; m: Mensagem; seguida: boolean };

const SP = { timeZone: "America/Sao_Paulo" } as const;
const diaDe = (em: string) => new Intl.DateTimeFormat("en-CA", { ...SP, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(em));
export const horaDe = (em: string) => new Intl.DateTimeFormat("pt-BR", { ...SP, hour: "2-digit", minute: "2-digit" }).format(new Date(em));
export function rotuloDoDia(dia: string, hoje: string): string {
  if (dia === hoje) return "Hoje";
  if (dia === somaDias(hoje, -1)) return "Ontem";
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${dia}T12:00:00Z`)).replace("-feira", "").replace(".", "").replace(" de ", " ");
}

/** An unknown kind of notice (a newer server) is left out. With a full page of messages, notices older than it too. */
export function montarChat(c: Chat, hoje: string): ItemChat[] {
  const corte = c.mensagens.length >= 100 ? Date.parse(c.mensagens[0]!.em) : 0;
  const tudo = [
    ...c.mensagens.map((m) => ({ em: m.em, m, a: null })),
    ...c.avisos.filter((a) => AVISO[a.tipo] && Date.parse(a.em) >= corte).map((a) => ({ em: a.em, m: null, a })),
  ].sort((x, y) => Date.parse(x.em) - Date.parse(y.em));
  const itens: ItemChat[] = [];
  let dia = "", ultimo = "";
  for (const { em, m, a } of tudo) {
    const d = diaDe(em);
    if (d !== dia) { itens.push({ tipo: "dia", id: `dia:${d}`, texto: rotuloDoDia(d, hoje) }); dia = d; ultimo = ""; }
    if (a) itens.push({ tipo: "aviso", id: a.id, aviso: a.tipo, texto: AVISO[a.tipo]!(a.nome ?? "Alguém") });
    else if (m) itens.push({ tipo: "msg", id: String(m.id), m, seguida: ultimo === m.user_id });
    ultimo = m?.user_id ?? "";
  }
  return itens;
}
