/* The race of the practice run: invented people with VANT's own avatars, never real sellers. */
import type { Corrida } from "../types";

const NOMES = ["Fábio M.", "Gabi S.", "Hugo L.", "Ivo P.", "Jana R.", "Kátia F.", "Leo A.", "Nina C.", "Otto B.", "Paula D.", "Rui N.", "Sara V.", "Téo G.", "Vera O."];
// without a photo the ranking shows the shield of the league: some of them are like that here too
const FOTOS = ["raio", null, "fogo", "vendedor", null, "alvo", "foguete", null, "diamante", "coroa"];
const ATIVO_MIN = [12, 95, 0, 60 * 26, 240, 33, 60 * 50, 180, 7, 60 * 74, 610];
const de = <T,>(lista: readonly T[], n: number): T => lista[n % lista.length] as T;

export function corridaDeExemplo(vendido: number, antes = 156, depois = 130): Corrida {
  const de1 = Math.max(1, Math.min(antes, depois) - 5), ate = Math.max(antes, depois) + (depois > antes ? 5 : 0);
  const agora = Date.now();
  const pessoas = Array.from({ length: ate - de1 + 1 }, (_, i) => de1 + i).filter((l) => l !== depois)
    .map((lugar) => {
      const foto = de(FOTOS, lugar * 3);
      return {
        lugar, nome: lugar === depois - 1 ? "Edu" : de(NOMES, lugar * 5), foto: foto && `/avatares/${foto}.svg`, verificado: lugar % 3 === 0,
        visto: new Date(agora - de(ATIVO_MIN, lugar * 7) * 60_000).toISOString(), total: Math.max(5, vendido + (depois - lugar) * 5),
      };
    });
  return { antes, depois, total: vendido, sem_hoje: 0, nome: "Você", foto: null, pessoas };
}
