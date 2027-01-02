/* How much someone without a sale in the month has to sell to enter the ranking, and how far more money takes them. */
export interface Degrau { valor: number; lugar: number }

/** The place that `valor` reaches today. On a tie the other seller stays ahead, so the card never promises too much. */
export const lugarCom = (valor: number, totais: number[]) => totais.filter((t) => t >= valor).length + 1;

const VALORES_LISTA_LONGA = [100, 300, 500];

/** `totais`: amounts of the ranking, highest first. First step = passes the last one of the list; then up to 3 better
    places: the next ones up while the list fits the screen (10), round amounts of a day's work when it is long. */
export function degrausDeEntrada(totais: number[]): { entrada: Degrau; proximos: Degrau[] } | null {
  const ultimo = totais[totais.length - 1];
  if (ultimo === undefined) return null;
  const degrau = (valor: number): Degrau => ({ valor, lugar: lugarCom(valor, totais) });
  const entrada = degrau(Math.floor(ultimo) + 1);
  const valores = totais.length > 10 ? VALORES_LISTA_LONGA : totais.slice(0, -1).reverse().map((t) => Math.floor(t) + 1);
  const proximos: Degrau[] = [];
  for (const d of valores.map(degrau)) {
    if (d.lugar < (proximos[proximos.length - 1] ?? entrada).lugar) proximos.push(d);
    if (proximos.length === 3) break;
  }
  return { entrada, proximos };
}
