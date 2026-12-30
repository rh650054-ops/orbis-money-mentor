/* The race as pure functions of time. `o` is the place while it moves (130.4 = between 130 and 131).
   Everybody else keeps the order: a neighbour of index j stands at place j+1 while the person is ahead
   of it and at place j after it goes ahead; the crossing happens while o goes through j..j+1. */
const PASSO_LENTO = 750; // ms for each of the last places, the ones that can be read
const LENTOS = 3;

export interface Quadro { o: number; fim: boolean }

/** Fast through the far places, one by one through the last three. */
export function lugarEm(ms: number, antes: number, depois: number): Quadro {
  const n = Math.abs(antes - depois);
  if (n === 0) return { o: depois, fim: true };
  if (ms <= 0) return { o: antes, fim: false };
  const sinal = depois > antes ? 1 : -1;
  const lentos = Math.min(LENTOS, n);
  const rapido = n > lentos ? Math.min(2200, 500 + n * 70) : 0;
  if (ms < rapido) return { o: antes + sinal * (n - lentos) * suave(ms / rapido), fim: false };
  const y = (ms - rapido) / PASSO_LENTO;
  const i = Math.floor(y);
  if (i >= lentos) return { o: depois, fim: true };
  return { o: antes + sinal * (n - lentos + i + suave(Math.min(1, (y - i) * 1.35))), fim: false };
}
const suave = (x: number) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2);

/** Index of somebody whose place today is `lugar`, in a list without the person. */
export const indiceDe = (lugar: number, depois: number) => (lugar < depois ? lugar : lugar - 1);

/** Distance in cards from the person (negative = above) and the place shown on that card. */
export function vizinho(j: number, o: number): { d: number; lugar: number } {
  const d = o >= j + 1 ? j - o : o <= j ? j + 1 - o : 1 - 2 * (o - j);
  return { d, lugar: o > j + 0.5 ? j : j + 1 };
}

/** How many sales of this size put the person ahead of the one right in front. */
export const vendasPraPassar = (falta: number, porVenda: number) => Math.max(1, Math.floor(Math.max(0, falta) / Math.max(1, porVenda)) + 1);

/** What the person's card shows while it moves up: always between who was just passed and who is next,
    so nobody ever sees R$ 125 below R$ 101. `totais` = total by index; at the end it is the real total. */
export function totalEm(o: number, antes: number, depois: number, inicio: number, total: number, totais: ReadonlyMap<number, number>): number {
  if (depois >= antes || o <= depois) return total;
  const de = (j: number) => Math.min(total, totais.get(j) ?? total);
  const parado = (k: number) => {
    if (k <= depois) return total;
    const atras = totais.get(k) ?? 0;
    const naFrente = de(k - 1);
    return k >= antes ? Math.min(naFrente, Math.max(atras, inicio)) : (Math.max(atras, 0) + naFrente) / 2;
  };
  const k = Math.floor(o);
  const f = o - k;
  // goes past whoever is on index k exactly when the two cards cross (half way)
  return f <= 0.5 ? parado(k) + (de(k) - parado(k)) * f * 2 : de(k) + (parado(k + 1) - de(k)) * (f - 0.5) * 2;
}
