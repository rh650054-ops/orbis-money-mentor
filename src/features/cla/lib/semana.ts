/* The clan week, from what the server sends: Monday to Friday follow the pact; Saturday counts for the month. */
import type { Membro, Painel } from "../types";

export const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex"] as const;
export const somaDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const segundaDe = (dia: string) => somaDias(dia, -((new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7));

/** The week the pact screen opens on: from Friday on there is nothing left to vote in this one. */
export const semanaDoPacto = (hoje: string) => {
  const seg = segundaDe(hoje);
  return hoje >= somaDias(seg, 4) ? somaDias(seg, 7) : seg;
};
export const semanaTexto = (seg: string) => {
  const f = (d: string) => new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`)).replace(".", "").replace(" de ", " ");
  return `${f(seg)} a ${f(somaDias(seg, 4))}`;
};

export type Bola = { rotulo: string; tipo: "feito" | "faltou" | "hoje" | "folga" | "futuro" | "vazio" | "meu" | "sabado"; texto?: string };

/** One circle per weekday, plus Saturday (outside the pact, still counts for the month). A missed day shows
 *  how many went out, never a name. "Folga" only exists in a week that has a pact: before that, a past day is empty. */
export function bolasDaSemana(p: Painel): Bola[] {
  const temPacto = p.dias.some((d) => d.no_pacto), meus = p.membros.find((m) => m.eu)?.votou ?? [];
  const sab = somaDias(p.semana, 5), foram = p.membros.filter((m) => m.vendeu.includes(sab)).length;
  const semana = p.dias.map((d, i): Bola => {
    const rotulo = DIAS[i] ?? "";
    const ali = p.membros.filter((m) => m.entrou_em <= d.dia);
    const saiu = ali.filter((m) => m.vendeu.includes(d.dia)).length;
    const texto = `${saiu}/${ali.length}`;
    if (d.dia === p.hoje && (d.no_pacto || saiu > 0)) return { rotulo, tipo: "hoje", texto };
    if (!d.no_pacto) return { rotulo, tipo: d.dia >= p.hoje && meus.includes(i + 1) ? "meu" : temPacto ? "folga" : d.dia < p.hoje ? "vazio" : "futuro" };
    if (d.dia > p.hoje) return { rotulo, tipo: "futuro" };
    return saiu >= ali.length ? { rotulo, tipo: "feito" } : { rotulo, tipo: "faltou", texto };
  });
  return [...semana, { rotulo: "Sáb", tipo: "sabado", texto: foram ? `${foram}/${p.membros.length}` : undefined }];
}

/** "Seg · Qua · Sex" */
export const diasTexto = (dias: number[]) => [...dias].sort().map((n) => DIAS[n - 1]).join(" · ");

/** How many pact days this person still owes (an extra weekday makes up for a missed one). */
export function faltasDe(m: Membro, p: Painel): number {
  const devia = p.dias.filter((d) => d.no_pacto && d.dia < p.hoje && d.dia >= m.entrou_em).length;
  const foi = p.dias.filter((d) => d.dia <= p.hoje && m.vendeu.includes(d.dia)).length;
  return Math.max(0, devia - foi);
}
/** Still possible to make it up this week? (a weekday left, today included when they have not sold yet) */
export const aindaRepoe = (m: Membro, p: Painel) => p.dias.some((d) => (d.dia > p.hoje && !d.no_pacto) || (d.dia === p.hoje && !d.no_pacto && !m.vendeu.includes(d.dia)));

/** "vendeu há 4 min", "na rua desde 13:10", "ainda não saiu" */
export function situacao(m: Membro, agora = Date.now()): string {
  if (m.ultima_venda) {
    const min = Math.max(0, Math.floor((agora - Date.parse(m.ultima_venda)) / 60_000));
    if (min < 1) return "vendeu agora";
    if (min < 60) return `vendeu há ${min} min`;
    if (!m.na_rua) return "já vendeu hoje";
  }
  if (m.na_rua && m.desde) return `na rua desde ${new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(m.desde))}`;
  return "ainda não saiu";
}
