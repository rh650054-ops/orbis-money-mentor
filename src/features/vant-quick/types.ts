import { z } from "zod";

/** The quick sale configured by the user, kept per account on this device. */
export const ConfigQuickSchema = z.object({
  valor: z.number().positive().max(5000),
  metodo: z.enum(["dinheiro", "pix", "cartao"]),
});
export type ConfigQuick = z.infer<typeof ConfigQuickSchema>;

/** Numbers shown by the performance widget. Display only: no token, nothing sensitive. */
export interface Painel {
  conta: string;
  /** Brazil date of these numbers (YYYY-MM-DD): another day means "no DEFCON today" on the widget */
  data: string;
  faturamento: number;
  meta: number;
  restante: number;
  /** 0..1 */
  progresso: number;
  vendas: number;
  abordagens: number;
  /** sales ÷ approaches, 0..1, null when there is no approach yet */
  conversao: number | null;
  /** ms since epoch */
  atualizadoEm: number;
}

/** Month goal widget ("Meta do mês", Rick 02/12): what the app knows of the month. The widget adds
    today's live figure (the same one the "Hoje" widget shows), so a sale made with the Quick buttons
    counts at once. Display only: no token, nothing sensitive. */
export interface Mes {
  conta: string;
  /** YYYY-MM of these numbers: another month makes the widget ask to open the app */
  mes: string;
  /** Brazil date (YYYY-MM-DD) these numbers were written */
  dia: string;
  /** sold this month BEFORE `dia` (same "vendido" as the Home: caiu + faltou cair) */
  ateOntem: number;
  /** sold on `dia` itself, as recorded (daily_sales) */
  doDia: number;
  /** the month goal of the profile (0 = not set) */
  meta: number;
  /** working weekdays, Calendar style: 1 = Sunday ... 7 = Saturday */
  diasTrabalho: number[];
  /** with an active profit mission (02/12): its work dates (YYYY-MM-DD) from today on, which replace
      the weekdays, and its profit target (the goal above is then the revenue the mission asks for) */
  datasTrabalho?: string[];
  lucroAlvo?: number | null;
  /** ms since epoch */
  atualizadoEm: number;
}

/** The current DEFCON block, for the Live Activity (lock screen and Dynamic Island). */
export interface Atividade {
  conta: string;
  /** the DEFCON session shown (review 28/11: answers of another session are dropped) */
  sessao?: string | null;
  inicio: number;
  fim: number;
  bloco: number;
  totalBlocos: number;
  faturamentoBloco: number;
  metaHora: number;
  vendasBloco: number;
  pausado: boolean;
  /** the day, as the app shows it (the iPhone replaces it with the server's after a widget tap) */
  faturamentoDia: number;
  metaDia: number;
  vendasDia: number;
  abordagensDia: number;
  /** the VANT Quick sale value, null when not set */
  rapidaValor: number | null;
  /** what the DEFCON is doing (09/12): a block running, its report on screen, the break before the
      next block, a pause, or the final card of an ended DEFCON */
  fase?: FaseQuick;
  /** ms: when the break / pause ends (the block's own end is `fim`); null when it has no clock */
  ate?: number | null;
}
export type FaseQuick = "bloco" | "relatorio" | "intervalo" | "pausa" | "encerrado";


/** Pix da confiança (test build, 25/12/2026): a customer who took the product and pays later. */
export const ContatoConfiancaSchema = z.object({
  id: z.string(),
  /** 11 digits, area code included */
  numero: z.string().regex(/^\d{11}$/),
  quando: z.number(),
  valor: z.number().optional(),
  /** first digit → OK on the widget; absent when finished inside the app */
  duracaoMs: z.number().optional(),
});
export type ContatoConfianca = z.infer<typeof ContatoConfiancaSchema>;
export const ConfiancaSchema = z.object({
  itens: z.array(ContatoConfiancaSchema),
  /** times the app opened in the middle of the typing */
  escapes: z.number(),
});
export type Confianca = z.infer<typeof ConfiancaSchema>;
