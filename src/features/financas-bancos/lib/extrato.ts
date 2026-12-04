/* The statement of ONE bank on the Bancos screen (28/11, Rick). Pure: the rows are the movements
   the app already imported (extrato_lista, the reader the Raio-X uses); here they are only
   filtered by the bank and by type, and summed. Imported rows carry the bank's NAME, not the
   connection, so two connections of the same institution share one statement. */
export interface Movimento {
  id: string; data: string; hora: string | null; descricao: string; comerciante: string | null;
  valor: number; tipo: "entrada" | "saida"; banco: string | null; movimento: string; categoria?: string | null;
}
export type TipoFiltro = "tudo" | "entrada" | "saida";

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export function doBanco(lista: Movimento[], banco: string): Movimento[] {
  const b = norm(banco);
  return lista.filter((m) => norm(m.banco) === b);
}

export function totais(lista: Movimento[]) {
  let entradas = 0, saidas = 0;
  for (const m of lista) { if (m.tipo === "entrada") entradas += m.valor; else saidas += m.valor; }
  return { entradas: Math.round(entradas * 100) / 100, saidas: Math.round(saidas * 100) / 100, qtd: lista.length };
}

export function porTipo(lista: Movimento[], tipo: TipoFiltro): Movimento[] {
  return tipo === "tudo" ? lista : lista.filter((m) => m.tipo === tipo);
}

/** The first day of this month and the previous ones, in Brazil time (yyyy-mm-01). */
export function mesesRecentes(n = 3, agora = new Date()): string[] {
  const hoje = agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const ano = Number(hoje.slice(0, 4)), mes = Number(hoje.slice(5, 7));
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(ano, mes - 1 - i, 1));
    return d.toISOString().slice(0, 10);
  });
}

export function nomeDoMes(iso: string): string {
  const s = new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const PEQUENAS = new Set(["de", "da", "das", "do", "dos", "e", "no", "na"]);
const titulo = (s: string) => s.toLowerCase().split(/\s+/).map((w, i) => (i > 0 && PEQUENAS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
const semCaixa = (s: string) => !/[a-zà-ÿ]/.test(s) || !/[A-ZÀ-Ý]/.test(s);  // ALL CAPS or all lower case
const chave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const semPix = (s: string) => s.replace(/^pix (recebido|enviado)\b.*?\b(de|para)\s+/i, "").trim();

/** Who/what the movement was, readable (29/11 18:02). The merchant field is often a cut, shouted
    copy of the bank's sentence: the full sentence wins when it contains it. "Pix recebido de X" →
    "X" (the category already says Pix); ALL-CAPS or all-lower names in normal case. */
export function nomeDoMovimento(m: Movimento): string {
  const com = semPix(m.comerciante?.trim() ?? ""), desc = semPix(m.descricao.trim());
  let s = !com ? desc : desc && chave(desc).includes(chave(com)) ? desc : com;
  if (s && semCaixa(s)) s = titulo(s);
  return s || "Movimento";
}

/* Periods of the statement (Rick, 29/11 18:02): last 7 days, this month and the two before. */
export interface Periodo { id: string; rotulo: string; meses: string[]; desde: string | null }
const hojeBR = (agora: Date) => agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export function periodos(agora = new Date()): Periodo[] {
  const m = mesesRecentes(3, agora);
  const d = new Date(`${hojeBR(agora)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 6);
  const desde = d.toISOString().slice(0, 10);
  const mesDesde = `${desde.slice(0, 7)}-01`;
  return [
    { id: "7d", rotulo: "7 dias", meses: mesDesde === m[0] ? [m[0]!] : [m[0]!, mesDesde], desde },
    { id: m[0]!, rotulo: "Este mês", meses: [m[0]!], desde: null },
    ...m.slice(1).map((x) => ({ id: x, rotulo: nomeDoMes(x), meses: [x], desde: null })),
  ];
}

export const noPeriodo = (lista: Movimento[], p: Periodo) => (p.desde ? lista.filter((x) => x.data >= p.desde!) : lista);

/** Movements by day, newest first, with the day's net (entries − exits). */
export function porDia(lista: Movimento[]): { dia: string; liquido: number; itens: Movimento[] }[] {
  const grupos = new Map<string, Movimento[]>();
  for (const x of lista) grupos.set(x.data, [...(grupos.get(x.data) ?? []), x]);
  return [...grupos.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([dia, itens]) => ({
    dia, itens, liquido: Math.round(itens.reduce((s, x) => s + (x.tipo === "entrada" ? x.valor : -x.valor), 0) * 100) / 100,
  }));
}

/** "Sex, 28 de nov." style day header. */
export function rotuloDia(iso: string): string {
  const s = new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
