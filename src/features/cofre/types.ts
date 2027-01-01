/* The vault ("cofre") of the Mês Blindado: the real account where the money set aside is. */
import { z } from "zod";

// a balance that did not arrive stays null: Number(null) would silently turn it into zero
const num = z.union([z.number(), z.string()]).transform(Number).pipe(z.number().finite());
const numOuNada = num.nullable();

export const marcaSchema = z.object({ valor: num, motivo: z.enum(["guardou", "pagou"]), saldo_antes: numOuNada, em: z.string() });
export const cofreSchema = z.object({
  tipo: z.enum(["conta", "caixinha", "nenhum"]),
  conexao: z.string().nullable(),
  banco: z.string().nullable(),
  status: z.string().nullable(),
  ativo: z.boolean(),
  recebe_venda: z.boolean(),
  saldo: numOuNada,
  lido_em: z.string().nullable(),
  falta_vista: num,
  saldo_visto: numOuNada,
  marcas: z.array(marcaSchema),
});

export type Marca = z.infer<typeof marcaSchema>;
export type Cofre = z.infer<typeof cofreSchema>;
export type TipoCofre = Cofre["tipo"];

/** What the app understood from the vault right now. */
export interface LeituraCofre {
  saldo: number | null;
  /** most that can count as "guardado"; null = unknown balance, nothing is cut */
  limite: number | null;
  /** marked as saved and not shown by the bank yet */
  esperando: number;
  /** bills paid moments ago whose money the bank may still show */
  pagoRecente: number;
  /** no trustworthy read: keep everything as it is */
  parado: boolean;
}

export interface OpcaoCofre {
  tipo: "conta" | "caixinha";
  conexao: string;
  banco: string;
  papel: "trabalho" | "pessoal" | null;
  saldo: number | null;
  recebeVenda: boolean;
  /** the bank needs a new authorization: cannot be chosen now */
  desconectado: boolean;
}
