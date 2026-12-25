/* Which rows of a live group board fit the running screen. The board never grows with the group:
   it shows up to `max` rows and always keeps the leader, whoever is right ahead of you, and you.
   Shared by the group X1 and by any other live board (up to 8 people or more). */
export interface PlacarPessoa {
  id: string;
  nome: string;
  avatar: string | null;
  total: number;
  eu: boolean;
  pos: number;
  /** gained a position in the last minutes */
  subindo?: boolean;
}

/** `grupo` comes ranked (highest total first). The returned rows keep that order. */
export function janelaDoPlacar<T extends PlacarPessoa>(grupo: T[], max = 3): T[] {
  if (grupo.length <= max) return grupo;
  const eu = grupo.findIndex((g) => g.eu);
  if (eu < 0) return grupo.slice(0, max);
  const dentro = new Set<number>([eu]);
  // by priority: right ahead of you, the leader, then the neighbours below and above
  const ordem = [eu - 1, 0];
  for (let d = 1; d < grupo.length; d++) ordem.push(eu + d, eu - 1 - d);
  for (const i of ordem) if (dentro.size < max && i >= 0 && i < grupo.length) dentro.add(i);
  return grupo.filter((_, i) => dentro.has(i));
}
