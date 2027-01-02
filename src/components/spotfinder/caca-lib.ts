/* Caça-Sinal: types, colours and small helpers shared by the screen pieces. */
export const GOLD = "#F5B800";
export const OK = "#3DD68C"; // money only
export const HOT = "#ff7a1a"; // only "this hour"
export const TXT2 = "#b9b3a6";
export const TXT3 = "#918a7d";
export const LINHA = "rgba(255,255,255,.09)";
export const CARTAO = { background: "#111111", border: `1px solid ${LINHA}` } as const;

export type Duracao = "curto" | "medio" | "longo";
export type Sinal = {
  osm_id: number; lat: number; lng: number; vias: string | null;
  distancia_km: number; densidade: number;
  vendedores: number; sessoes: number; total: number | null; minutos: number | null; rs_hora: number | null;
  horas: number[] | null; bom: number; medio: number; ruim: number;
  duracao: Duracao | null; duracao_votos: number; score: number;
};
export type Meu = { osm_id: number; lat: number | null; lng: number | null; vias: string | null; dias: number; total: number; minutos: number; rs_hora: number | null; melhor_dia_semana: number | null; melhor_hora: number | null; ultima_data: string };
export type Cidade = { cidade: string; uf: string; total: number };

export const DIAS_SEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const DUR: Record<Duracao, { l: string; s: string }> = { curto: { l: "Curto", s: "até 30s" }, medio: { l: "Médio", s: "30 a 60s" }, longo: { l: "Longo", s: "mais de 60s" } };
export const RAIOS = [2, 5, 10];

export function picos(horas: number[] | null): string | null {
  if (!horas || horas.length < 24) return null;
  const total = horas.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  const idx = horas.map((v, i) => ({ v, i })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 2).map((x) => x.i).sort((a, b) => a - b);
  if (idx.length === 2 && idx[1]! - idx[0]! === 1) return `${idx[0]}h às ${idx[1]! + 1}h`; // two hours in a row are one stretch
  return idx.map((h) => `${h}h às ${h + 1}h`).join(" e ");
}
export const km = (n: number) => `${n.toFixed(1).replace(".", ",")} km`;
export const rota = (s: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
