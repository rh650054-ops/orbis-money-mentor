/* The race of the practice run: invented people with drawn faces, never real sellers. */
import type { Corrida } from "../types";

const NOMES = ["Fábio", "Gabi", "Hugo", "Ivo", "Jana", "Kátia", "Leo", "Nina", "Otto", "Paula", "Rui", "Sara", "Téo", "Vera"];
const de = <T,>(lista: readonly T[], n: number): T => lista[n % lista.length] as T;

function rosto(n: number): string {
  const k = n * 7919 + 13;
  const pele = de(["#F1C7A0", "#D79E70", "#A9683F", "#7C4A2B", "#5B3521"], k);
  const cabelo = de(["#17120F", "#3A2215", "#6A4322", "#0E0E10", "#8C5B2C"], Math.floor(k / 5));
  const fundo = de(["#31566B", "#6B4A31", "#3F5E3A", "#6A3345", "#4A3F73", "#7A6320"], Math.floor(k / 3));
  const roupa = de(["#E9E2D2", "#D9503F", "#2F8F6B", "#F5B800", "#3C6FB5"], Math.floor(k / 7));
  const topo = de([
    `<path d="M11 19C10 8 30 8 29 19 27 13 13 13 11 19Z" fill="${cabelo}"/>`,
    `<path d="M10 30C7 9 33 9 30 30L27 30C29 17 27 15 20 15 13 15 11 17 13 30Z" fill="${cabelo}"/>`,
    `<path d="M11 17C11 8 29 8 29 17L34 18 34 20 11 19Z" fill="${roupa}"/>`,
  ], Math.floor(k / 11));
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${fundo}"/><path d="M6 40C7 30 33 30 34 40Z" fill="${roupa}"/><rect x="17" y="26" width="6" height="7" fill="${pele}"/><circle cx="20" cy="20" r="8.6" fill="${pele}"/>${topo}<path d="M17 24Q20 26 23 24" stroke="#1a1210" fill="none"/></svg>`)}`;
}

export function corridaDeExemplo(vendido: number): Corrida {
  const antes = 156, depois = 130;
  const pessoas = Array.from({ length: antes - depois + 9 }, (_, i) => depois - 5 + i).filter((l) => l !== depois && l <= antes)
    .map((lugar) => ({ lugar, nome: lugar === depois - 1 ? "Edu" : de(NOMES, lugar * 5), foto: rosto(lugar), total: Math.max(5, vendido + (depois - lugar) * 5) }));
  return { antes, depois, total: vendido, sem_hoje: 0, nome: "Você", foto: null, pessoas };
}
