/* THE RULE of the vault (Rick, 01/01/2027), pure: no screen, no database.
   guardado = what the person marked, never more than the balance of the account they chose.
   When the balance is short, the cut takes the goals first and then the bills, the one due last first.
   What the person marked is never changed: these functions return an adjusted COPY.

   Two safeties:
   · a "Guardei" just tapped is not cut by an old balance: it waits for the bank (24 h; pots 48 h). The wait is
     measured against the READ time, so a bank that stopped sending changes nothing, however long it takes;
   · an unknown balance is null, never zero: no limit at all. */
import type { Cofre, LeituraCofre, Marca } from "../types";

const HORA = 3600_000;
/** how long a mark waits for the bank: accounts are read through the day, pots once a day */
export const ESPERA_H = { conta: 24, caixinha: 48, nenhum: 0 } as const;
/** older than this, the screen says "sem leitura desde" */
const VELHO_H = { conta: 26, caixinha: 50, nenhum: 0 } as const;
const c2 = (n: number) => Math.round(n * 100) / 100;
const soma = (l: Marca[]) => l.reduce((s, m) => s + m.valor, 0);

export function lerCofre(c: Cofre | null | undefined, desconectado = false, agora = Date.now()): LeituraCofre | null {
  if (!c || !c.ativo || c.tipo === "nenhum") return null;
  const lido = c.lido_em ? Date.parse(c.lido_em) : null;
  const espera = ESPERA_H[c.tipo] * HORA;
  const recentes = c.marcas.filter((m) => lido === null || lido < Date.parse(m.em) + espera);
  const guardou = recentes.filter((m) => m.motivo === "guardou");
  const base = guardou.find((m) => m.saldo_antes !== null)?.saldo_antes ?? null;
  const subiu = base !== null && c.saldo !== null ? Math.max(0, c.saldo - base) : 0;
  const esperando = c2(Math.max(0, soma(guardou) - subiu));
  return {
    saldo: c.saldo,
    limite: c.saldo === null ? null : c2(Math.max(0, c.saldo) + esperando),
    esperando,
    pagoRecente: c2(Math.max(0, soma(recentes.filter((m) => m.motivo === "pagou")))),
    parado: desconectado || c.saldo === null || lido === null || agora - lido > VELHO_H[c.tipo] * HORA,
  };
}

export interface ContaCofre { id: string; amount: number; saved_amount: number; paid: boolean }
export interface MetaCofre { id: string; target_amount: number; current_amount: number; status: string; prazo?: string | null }
export interface Ajuste<C, M> {
  contas: C[];
  metas: M[];
  /** everything marked (bills still open + active goals) */
  marcado: number;
  /** how much of it is not in the vault */
  falta: number;
  nasContas: number;
  nosObjetivos: number;
}

const naConta = (b: ContaCofre) => (b.paid ? 0 : Math.max(0, Math.min(Number(b.saved_amount) || 0, Number(b.amount) || 0)));
const naMeta = (g: MetaCofre) => (g.status === "active" ? Math.max(0, Number(g.current_amount) || 0) : 0);
const PRAZO: Record<string, number> = { curto: 0, medio: 1, longo: 2 };
const prazo = (g: MetaCofre) => PRAZO[g.prazo ?? "medio"] ?? 1;

/** Takes `cortar` from the list in order; returns id → value left. */
function cortarEmOrdem<T extends { id: string }>(ordem: T[], tem: (x: T) => number, cortar: number) {
  const ficou = new Map<string, number>();
  let resto = cortar;
  for (const x of ordem) {
    if (resto <= 0.005) break;
    const tira = Math.min(resto, tem(x));
    if (tira <= 0) continue;
    ficou.set(x.id, c2(tem(x) - tira));
    resto = c2(resto - tira);
  }
  return { ficou, resto };
}

/** `venceEm` = when each bill is due (ms); null = no date. Without a cut the same arrays come back, untouched. */
export function aplicarCofre<C extends ContaCofre, M extends MetaCofre>(
  contas: C[], metas: M[], limite: number | null, venceEm: (c: C) => number | null,
): Ajuste<C, M> {
  const totalContas = c2(contas.reduce((s, b) => s + naConta(b), 0));
  const totalMetas = c2(metas.reduce((s, g) => s + naMeta(g), 0));
  const marcado = c2(totalContas + totalMetas);
  const falta = limite === null ? 0 : c2(Math.max(0, marcado - Math.max(0, limite)));
  if (falta <= 0.005) return { contas, metas, marcado, falta: 0, nasContas: totalContas, nosObjetivos: totalMetas };

  // the goal at the end of the line (long term, then the one missing the most) gives first
  const filaMetas = [...metas].sort((a, z) => prazo(z) - prazo(a)
    || (Number(z.target_amount) - Number(z.current_amount)) - (Number(a.target_amount) - Number(a.current_amount)));
  const m = cortarEmOrdem(filaMetas, naMeta, falta);
  const data = (b: C) => venceEm(b) ?? Number.MAX_SAFE_INTEGER;
  const k = cortarEmOrdem([...contas].sort((a, z) => data(z) - data(a)), naConta, m.resto);
  const novasContas = contas.map((b) => (k.ficou.has(b.id) ? { ...b, saved_amount: k.ficou.get(b.id)! } : b));
  const novasMetas = metas.map((g) => (m.ficou.has(g.id) ? { ...g, current_amount: m.ficou.get(g.id)! } : g));
  return {
    contas: novasContas, metas: novasMetas, marcado, falta,
    nasContas: c2(novasContas.reduce((s, b) => s + naConta(b), 0)),
    nosObjetivos: c2(novasMetas.reduce((s, g) => s + naMeta(g), 0)),
  };
}

/** What to store when `add` more is saved. Putting back money that had left does not count twice: with 1.200 marked
    and 1.080 in the vault, saving 120 keeps the mark at 1.200. Without a cut it is the plain sum. */
export const somarAoMarcado = (marcado: number, valendo: number, add: number): number => Math.max(marcado, valendo + add);

export type Situacao = "parado" | "esperando" | "venda_junto" | "sobrando" | "bate";

/** One state at a time for the strip, the most important first. */
export function situacaoDoCofre(c: Cofre, l: LeituraCofre, marcado: number): { situacao: Situacao; valor: number } {
  if (l.parado) return { situacao: "parado", valor: 0 };
  const saldo = l.saldo ?? 0;
  const esperando = c2(Math.min(l.esperando, Math.max(0, marcado - saldo)));
  if (esperando > 0.5) return { situacao: "esperando", valor: esperando };
  if (c.recebe_venda) return { situacao: "venda_junto", valor: 0 };
  const sobra = c2(saldo - marcado - l.pagoRecente);
  return sobra > 0.5 ? { situacao: "sobrando", valor: sobra } : { situacao: "bate", valor: 0 };
}

/** The notice opens when MORE is missing than the person already saw, and only on a trustworthy read. */
export const deveAvisar = (c: Cofre, l: LeituraCofre, falta: number): boolean => !l.parado && falta > c.falta_vista + 0.5;
/** Nothing to tell, but what was seen is out of date: remember the new balance quietly. */
export const deveLembrar = (c: Cofre, l: LeituraCofre, falta: number): boolean =>
  !l.parado && !deveAvisar(c, l, falta) && (c.falta_vista - falta > 0.5 || c.saldo_visto === null || Math.abs(c.saldo_visto - (l.saldo ?? 0)) > 0.5);
