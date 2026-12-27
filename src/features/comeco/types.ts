import { z } from "zod";

/* What comeco_estado() returns. Every date is computed by the server, in Brasília days. */
export const estadoComecoSchema = z.object({
  pode_marcar: z.boolean(),
  /** the account lives the new start (stays true after the test) */
  novo: z.boolean().optional().default(false),
  hoje: z.string().optional(),
  cadastro: z.string().nullish(),
  fim: z.string().nullish(),
  chave: z.string().nullish(),
  combinado: z.object({ dia: z.string(), hora: z.number(), tem_aviso: z.boolean() }).nullable(),
});
export type EstadoComeco = z.infer<typeof estadoComecoSchema>;
export type CombinadoReal = NonNullable<EstadoComeco["combinado"]>;

/* What comeco_resumo() returns: the numbers of the days with VANT, used by day 2 and by the offers. */
export const resumoComecoSchema = z.object({
  hoje: z.string(),
  fim: z.string().nullable(),
  assinante: z.boolean(),
  dias_vendidos: z.number(),
  vendido: z.number(),
  vendido_hoje: z.number(),
  gasto: z.number(),
  gasto_hoje: z.number(),
  vendas: z.number(),
  no_pix: z.number(),
  abordagens_hoje: z.number(),
  lugar: z.number().nullable(),
  horas: z.array(z.object({ hora: z.number(), total: z.number() })),
  pode_dia_extra: z.boolean(),
});
export type ResumoComeco = z.infer<typeof resumoComecoSchema>;
