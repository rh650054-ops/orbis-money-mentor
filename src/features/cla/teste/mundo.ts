/* TEST BUILD ONLY: the make-believe world of the clan test. Example people and clans, example values.
   Nothing here reads or writes the real database. */
import { BRASAO_INICIAL } from "../lib/brasao";
import { segundaDe, somaDias } from "../lib/semana";
import type { Brasao } from "../types";

export type Venda = { cla: string; quem: string; dia: string; valor: number; em: number };
export type ClaTeste = { id: string; nome: string; brasao: Brasao; capitao: string; membros: { id: string; entrou: string; em?: number }[]; chamados: string[]; semanas: string[] };
export type Mundo = {
  ligado: boolean; hoje: string; inicio: string; vividos: string[]; faltoso: boolean;
  cla: ClaTeste | null; votos: Record<string, Record<string, number[]>>; vendas: Venda[]; avisados: string[];
  /** the chat; absent in a test started before it existed */
  chat?: { id: number; quem: string; texto: string; em: string }[]; visto?: number; bloqueados?: string[]; denunciadas?: number[];
};

const b = (forma: number, simb: string, cor: string, campo: string): Brasao => ({ forma, simb, cor, campo });
export const PESSOAS: { id: string; nome: string; dias: number[] }[] = [
  { id: "eu", nome: "Você", dias: [1, 2, 3, 5] }, { id: "bia", nome: "Bia", dias: [1, 2, 3, 5] }, { id: "teo", nome: "Téo", dias: [1, 2, 4, 5] },
  { id: "dani", nome: "Dani", dias: [1, 3, 5] }, { id: "caio", nome: "Caio", dias: [2, 3, 5] }, { id: "nina", nome: "Nina", dias: [1, 2, 3, 4] },
  { id: "duda", nome: "Duda", dias: [2, 3, 4] }, { id: "rafa", nome: "Rafa", dias: [1, 3, 5] },
];
export const nomeDe = (id: string) => PESSOAS.find((p) => p.id === id)?.nome ?? "Vendedor";
/** `forca` = what one person of that clan sells on a day, more or less. */
export const RIVAIS: { id: string; nome: string; brasao: Brasao; nivel: number; membros: number; forca: number }[] = [
  { id: "r1", nome: "Faixa Dupla", brasao: b(3, "leao", "laranja", "faixa"), nivel: 2, membros: 8, forca: 78 },
  { id: "r2", nome: "Hora do Rush", brasao: b(2, "foguete", "azul", "raios"), nivel: 1, membros: 6, forca: 88 },
  { id: "r3", nome: "Pista Livre", brasao: b(0, "pantera", "turquesa", "raios"), nivel: 1, membros: 5, forca: 92 },
  { id: "r4", nome: "Giro Certo", brasao: b(0, "caramelo", "azul", "ponta"), nivel: 1, membros: 5, forca: 80 },
  { id: "r5", nome: "Reta Final", brasao: b(1, "lobo", "roxo", "raios"), nivel: 1, membros: 4, forca: 84 },
  { id: "r6", nome: "Asa Delta", brasao: b(1, "asas", "rosa", "listras"), nivel: 1, membros: 4, forca: 66 },
  { id: "r7", nome: "Sol a Pino", brasao: b(2, "sol", "vermelho", "metade"), nivel: 1, membros: 2, forca: 90 },
];

/** Always the same number for the same text, so a test can be repeated. */
export function sorte(t: string): number {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
const dez = (v: number) => Math.max(10, Math.round(v / 10) * 10);
export const diaDaSemana = (dia: string) => ((new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7) + 1; // 1 = Monday .. 7 = Sunday

/** What happened on a finished day: the rivals sold, and in my clan everybody who had picked that day. */
export function viverDia(m: Mundo, dia: string) {
  if (m.vividos.includes(dia)) return;
  m.vividos.push(dia);
  const n = diaDaSemana(dia);
  if (n === 7) return;
  const em = Date.parse(`${dia}T21:00:00Z`);
  const jaTem = (cla: string, quem?: string) => m.vendas.some((v) => v.cla === cla && v.dia === dia && (!quem || v.quem === quem));
  if (n < 6 || !m.vendas.some((v) => v.dia === dia)) for (const r of RIVAIS) if (!jaTem(r.id)) m.vendas.push({ cla: r.id, quem: r.id, dia, valor: dez(r.membros * r.forca * (0.5 + sorte(r.id + dia) * 0.7)), em });
  const c = m.cla;
  if (!c || n === 6) return;
  c.membros.forEach(({ id, entrou }, i) => {
    const combinou = m.votos[segundaDe(dia)]?.[id]?.includes(n), falta = m.faltoso && i === c.membros.length - 1 && i > 0;
    if (entrou <= dia && combinou && !falta && !jaTem(c.id, id)) m.vendas.push({ cla: c.id, quem: id, dia, valor: dez(60 + sorte(id + dia) * 90), em });
  });
}

/** A new test: `time` = my clan already with 5 people; otherwise only me, to walk through the calls. */
export function novoMundo(hoje: string, base: { nome: string; brasao: Brasao } | null, time: boolean): Mundo {
  const mes = `${hoje.slice(0, 7)}-01`, entrou = time ? mes : hoje;
  const m: Mundo = { ligado: true, hoje, inicio: mes, vividos: [], faltoso: false, votos: {}, vendas: [], avisados: [],
    cla: { id: `teste${Date.now()}`, nome: base?.nome ?? "Águias do Farol", brasao: base?.brasao ?? BRASAO_INICIAL, capitao: "eu", chamados: [], semanas: [],
      membros: (time ? ["eu", "bia", "teo", "dani", "caio"] : ["eu"]).map((id) => ({ id, entrou })) } };
  if (time) for (let s = segundaDe(mes); s <= hoje; s = somaDias(s, 7)) m.votos[s] = Object.fromEntries(m.cla!.membros.map(({ id }) => [id, PESSOAS.find((p) => p.id === id)!.dias]));
  for (let d = mes; d < hoje; d = somaDias(d, 1)) viverDia(m, d);
  return m;
}
