import { calcularPlano, type PlanoCalculado } from "@/shared/onboarding/plano";

export const PRODUTOS = [
  { id: "Mentos", emoji: "🍬", preco: 5 }, { id: "Água", emoji: "💧", preco: 5 }, { id: "Batida", emoji: "🥤", preco: 15 },
  { id: "Tortinha", emoji: "🥧", preco: 10 }, { id: "Outro", emoji: "📦", preco: 10 },
] as const;
export type NomeProduto = (typeof PRODUTOS)[number]["id"];

/** Same maths as "Editar planejamento". Without `horasDia`: 8, the usual answer. */
export const montarPlano = (metaMensal: number, diasSemana: number, horaInicio: number, mais: { horasDia?: number; dias?: string[] } = {}): PlanoCalculado =>
  calcularPlano({ metaMensal, diasSemana, horasDia: mais.horasDia ?? 8, horaInicio, ...(mais.dias ? { dias: mais.dias } : {}) });

export const quantasVendas = (valor: number, preco: number) => Math.max(1, Math.ceil(valor / Math.max(1, preco)));
export const emVendas = (n: number) => `${n} ${n === 1 ? "venda" : "vendas"}`;
