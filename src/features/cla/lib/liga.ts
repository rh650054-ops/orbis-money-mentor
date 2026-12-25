/* Clan leagues: same badges as the seller ranking, but by the amount the clan sold in the month, so a small
   clan also climbs. Everyone starts again at Bronze on the 1st. Amounts are a proposal, all in this list. */
import bronze from "@/assets/badges/bronze.png";
import platina from "@/assets/badges/platina.png";
import ouro from "@/assets/badges/ouro.png";
import diamante from "@/assets/badges/diamante.png";
import graoMestre from "@/assets/badges/grao-mestre.png";
import lenda from "@/assets/badges/lenda.png";
import type { LinhaRanking } from "../types";

export interface LigaCla { nome: string; de: number; cor: string; icone: string }
export const LIGAS: LigaCla[] = [
  { nome: "Bronze", de: 0, cor: "#CD7F45", icone: bronze },
  { nome: "Platina", de: 5_000, cor: "#9FB2CC", icone: platina },
  { nome: "Ouro", de: 15_000, cor: "#F2B43A", icone: ouro },
  { nome: "Diamante", de: 25_000, cor: "#4FD8F5", icone: diamante },
  { nome: "Grão-Mestre", de: 35_000, cor: "#E6EEFF", icone: graoMestre },
  { nome: "Lenda", de: 50_000, cor: "#B47CFF", icone: lenda },
];
export const nivelLiga = (total: number) => LIGAS.reduce((k, l, i) => (total >= l.de ? i : k), 0);
export const ligaDe = (total: number) => LIGAS[nivelLiga(total)]!;
export const proximaLiga = (total: number): LigaCla | null => LIGAS[nivelLiga(total) + 1] ?? null;
/** 0..100 between this league and the next one */
export function progressoLiga(total: number): number {
  const p = proximaLiga(total);
  if (!p) return 100;
  const de = ligaDe(total).de;
  return Math.max(0, Math.min(100, ((total - de) / (p.de - de)) * 100));
}
/** 0..100 along the whole trail (every league takes the same width) */
export const progressoTrilha = (total: number) => Math.min(100, ((nivelLiga(total) + progressoLiga(total) / 100) / (LIGAS.length - 1)) * 100);

/** rows of the list below the podium: all when few; around my clan when many */
export function linhasDaLista(r: LinhaRanking[], tudo: boolean): LinhaRanking[] {
  const resto = r.slice(3);
  if (tudo || resto.length <= 5) return resto;
  const eu = r.findIndex((c) => c.meu);
  const fica = new Set([3, 4, 5, eu - 1, eu, eu + 1]);
  return r.filter((_, i) => i > 2 && fica.has(i));
}
export const diasNoMes = (hoje: string) => {
  const [a, m, d] = hoje.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m, 0)).getUTCDate() - d + 1;
};
export const nomeDoMes = (hoje: string) => new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(`${hoje}T12:00:00Z`));
