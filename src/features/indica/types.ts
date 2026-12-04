import { z } from "zod";

const num = z.coerce.number().catch(0);
const txt = z.string().nullable().optional().transform((v) => v ?? null);

export const precosSchema = z
  .object({ essencial: num, pro_mensal: num, pro_anual: num })
  .catch({ essencial: 29.9, pro_mensal: 49.9, pro_anual: 337.45 });

const regrasSchema = z.object({
  pct: num,
  saque_minimo: num,
  /** monthly cycle (01/12): paid on dia_pagamento (next business day); requests up to dia_corte go to that month */
  dia_pagamento: num.optional(),
  dia_corte: num.optional(),
  proximo_pagamento: txt,
  prazo_pedido: txt,
  validade_dias: num.optional(),
  precos: precosSchema,
});

export const estadoComissao = z
  .enum(["pendente", "disponivel", "em_processamento", "paga", "estornada", "estornada_depois_do_saque", "em_analise", "estorno"])
  .catch("pendente");

const comissaoSchema = z.object({
  id: z.number(),
  cliente: z.string().catch("Cliente"),
  plano: txt,
  valor: num,
  origem: txt,
  data: txt,
  libera_em: txt,
  estado: estadoComissao,
});

const saqueSchema = z.object({
  id: z.number(),
  valor: num,
  estado: z.enum(["solicitado", "aprovado", "pago", "recusado"]).catch("solicitado"),
  pix: txt,
  pedido_em: txt,
  pago_em: txt,
  comprovante: txt,
  motivo: txt,
  pagar_em: txt,
});

export const painelParticipanteSchema = z.object({
  participa: z.literal(true),
  bloqueado: z.boolean().catch(false),
  ativo: z.boolean().catch(true),
  vant_id: z.string(),
  codigo: z.string(),
  link: z.string(),
  saldo: z.object({ disponivel: num, pendente: num, em_analise: num, em_processamento: num, pago: num }),
  saque_minimo: num,
  falta_para_saque: num,
  primeiro_saque: z.boolean().catch(true),
  pode_sacar: z.boolean().catch(false),
  pix: z.object({ tipo: txt, mascarado: txt }).nullable().catch(null),
  funil: z.object({ cliques: num, cadastros: num, testes: num, assinantes: num }),
  comissoes: z.array(comissaoSchema).catch([]),
  indicados: z.array(z.object({ cliente: z.string().catch("Cliente"), estado: z.string(), desde: txt })).catch([]),
  saques: z.array(saqueSchema).catch([]),
  regras: regrasSchema,
});

export const painelForaSchema = z.object({
  participa: z.literal(false),
  pode_participar: z.boolean().catch(false),
  outro_contrato: z.boolean().optional(),
  termos_versao: txt,
  regras: regrasSchema.optional(),
});

export const painelSchema = z.discriminatedUnion("participa", [painelParticipanteSchema, painelForaSchema]);

export const materialSchema = z.object({
  id: z.number(),
  tipo: z.enum(["story", "whatsapp", "mensagem", "video"]),
  titulo: z.string(),
  texto: txt,
  arquivo: txt,
});

export type Painel = z.infer<typeof painelSchema>;
export type PainelParticipante = z.infer<typeof painelParticipanteSchema>;
export type PainelFora = z.infer<typeof painelForaSchema>;
export type Comissao = z.infer<typeof comissaoSchema>;
export type Saque = z.infer<typeof saqueSchema>;
export type Precos = z.infer<typeof precosSchema>;
export type Material = z.infer<typeof materialSchema>;
export type EstadoComissao = z.infer<typeof estadoComissao>;
export type TipoPix = "cpf" | "cnpj" | "celular" | "email" | "aleatoria";
