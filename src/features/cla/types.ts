/* What the cla_* functions return. Of another member, only the total of today ever comes. */
import { z } from "zod";

export const brasaoSchema = z.object({ forma: z.coerce.number(), simb: z.string(), cor: z.string(), campo: z.string() });
export type Brasao = z.infer<typeof brasaoSchema>;

const claBase = z.object({ id: z.string(), nome: z.string(), brasao: brasaoSchema, nivel: z.number() });

export const conviteSchema = claBase.extend({ por: z.string(), membros: z.number() });
export type Convite = z.infer<typeof conviteSchema>;

export const estadoSchema = z.object({
  pode_criar: z.boolean(),
  cla: claBase.extend({ sou_capitao: z.boolean(), membros: z.number(), na_rua: z.number() }).nullable(),
  aviso: z.object({ de: z.string() }).nullable(),
  convites: z.array(conviteSchema),
});
export type EstadoCla = z.infer<typeof estadoSchema>;

const membroSchema = z.object({
  user_id: z.string(), nome: z.string(), avatar: z.string().nullable(), eu: z.boolean(), capitao: z.boolean(), entrou_em: z.string(),
  /** null = has not voted this week */
  votou: z.array(z.number()).nullable(),
  /** days of the week with a sale (never the amount) */
  vendeu: z.array(z.string()),
  na_rua: z.boolean(), desde: z.string().nullable(), ultima_venda: z.string().nullable(), avisado: z.boolean(),
});
export type Membro = z.infer<typeof membroSchema>;

export const painelSchema = z.object({
  hoje: z.string(), semana: z.string(),
  cla: claBase.extend({ codigo: z.string(), sou_capitao: z.boolean(), semanas: z.number() }),
  total: z.coerce.number(), meu_hoje: z.coerce.number(),
  dias: z.array(z.object({ dia: z.string(), votos: z.number(), membros: z.number(), no_pacto: z.boolean() })),
  membros: z.array(membroSchema),
  chamados: z.array(z.object({ user_id: z.string(), nome: z.string(), avatar: z.string().nullable() })),
});
export type Painel = z.infer<typeof painelSchema>;

export const rankingSchema = z.array(z.object({
  cla_id: z.string(), nome: z.string(), brasao: brasaoSchema, nivel: z.number(), membros: z.number(),
  total: z.coerce.number(), hoje: z.coerce.number(), posicao: z.number(), ontem: z.number(), meu: z.boolean(),
}));
export type LinhaRanking = z.infer<typeof rankingSchema>[number];

export const missoesSchema = z.object({ todos_na_rua: z.string().nullable(), pactos: z.number(), dias_rua: z.number(), dias_meta: z.number() });
export type Missoes = z.infer<typeof missoesSchema>;

export const sugestoesSchema = z.array(z.object({ user_id: z.string(), nome: z.string(), avatar: z.string().nullable(), dias: z.number() }));
export const previaSchema = claBase.extend({ membros: z.number(), capitao: z.string().nullable() });
export const selosSchema = z.array(z.object({ user_id: z.string(), nome: z.string(), brasao: brasaoSchema, nivel: z.number() }));
export type Selo = z.infer<typeof selosSchema>[number];

/** Saturday war (test build). */
export const guerraSchema = z.object({
  fase: z.enum(["espera", "vespera", "vivo", "fim"]), sabado: z.string(),
  clas: z.array(claBase.omit({ id: true }).extend({ cla_id: z.string(), membros: z.number(), total: z.coerce.number(), posicao: z.number(), meu: z.boolean() })),
});
export type Guerra = z.infer<typeof guerraSchema>;
export type ClaGuerra = Guerra["clas"][number];
/** Today, person by person, only inside my clan (cla_ao_vivo). */
export const aoVivoSchema = z.array(z.object({ user_id: z.string(), nome: z.string(), avatar: z.string().nullable(), eu: z.boolean(), na_rua: z.boolean(), total: z.coerce.number() }));
export type Vendedor = z.infer<typeof aoVivoSchema>[number];

/** The chat: messages, and game notices worked out by the server (who, what and when; never an amount). */
export const chatSchema = z.object({
  mensagens: z.array(z.object({ id: z.number(), user_id: z.string(), nome: z.string(), avatar: z.string().nullable(), eu: z.boolean(), denunciada: z.boolean(), texto: z.string(), em: z.string() })),
  avisos: z.array(z.object({ id: z.string(), tipo: z.string(), nome: z.string().nullable(), em: z.string() })),
  bloqueados: z.array(z.object({ user_id: z.string(), nome: z.string() })),
});
export type Chat = z.infer<typeof chatSchema>;
export type Mensagem = Chat["mensagens"][number];
