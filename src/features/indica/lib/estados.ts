import type { EstadoComissao } from "../types";

/** Label and tone of each commission state, as the seller reads it. */
export const ESTADO: Record<EstadoComissao, { rotulo: string; tom: "ouro" | "verde" | "neutro" | "vermelho"; risca?: boolean }> = {
  pendente: { rotulo: "Pendente", tom: "ouro" },
  disponivel: { rotulo: "Disponível", tom: "verde" },
  em_processamento: { rotulo: "No saque", tom: "neutro" },
  paga: { rotulo: "Paga", tom: "neutro" },
  estornada: { rotulo: "Estornada", tom: "vermelho", risca: true },
  estornada_depois_do_saque: { rotulo: "Estornada", tom: "vermelho" },
  em_analise: { rotulo: "Em análise", tom: "neutro" },
  estorno: { rotulo: "Estorno", tom: "vermelho" },
};

export const COR_DO_TOM = {
  ouro: "text-primary",
  verde: "text-success",
  neutro: "text-muted-foreground",
  vermelho: "text-destructive",
} as const;

export const ESTADO_SAQUE = {
  solicitado: "Pedido recebido",
  aprovado: "Em processamento",
  pago: "Pago",
  recusado: "Recusado",
} as const;

/** "Faltam apenas R$ X para seu primeiro saque" / "... próximo saque". */
export function fraseFalta(falta: number, primeiro: boolean, fmt: (v: number) => string): string | null {
  if (falta <= 0) return null;
  return `Faltam apenas ${fmt(falta)} para seu ${primeiro ? "primeiro" : "próximo"} saque`;
}
