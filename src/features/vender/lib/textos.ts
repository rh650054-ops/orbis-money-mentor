/* Words of the Vender tab. Short, one idea per line, no "conciliado". */
import { demoraDoBanco } from "@/components/conectar/banco-pix";
import { formatCurrency } from "@/shared/lib/utils";
import type { DiaConc } from "../types";
import type { ContaDoDia } from "./conciliacao";

export const reais = (v: number) => formatCurrency(v).replace(/,00$/, "");

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const rotuloDoDia = (iso: string, hoje: string) =>
  iso === hoje ? "hoje" : `${SEMANA[new Date(`${iso}T12:00:00`).getDay()] ?? ""} ${iso.slice(8, 10)}`;

/** "Lido às 14:48"; a reading from another day also says which. */
export function quandoLeu(iso: string | null): string {
  if (!iso) return "Aguardando o banco";
  const tz = { timeZone: "America/Sao_Paulo" } as const;
  const dia = (d: Date) => d.toLocaleDateString("pt-BR", { ...tz, day: "2-digit", month: "2-digit" });
  const d = new Date(iso);
  const hora = d.toLocaleTimeString("pt-BR", { ...tz, hour: "2-digit", minute: "2-digit" });
  return dia(d) === dia(new Date()) ? `Lido às ${hora}` : `Lido em ${dia(d)}, às ${hora}`;
}

/** "11 no Pix e 2 na maquininha"; before the new function is live, only the count. */
export function origemDasEntradas(d: DiaConc): string {
  if (d.qtd <= 0) return "nenhuma entrada ainda";
  const maq = d.maq_qtd ?? 0;
  if (d.maq_qtd === undefined) return d.qtd === 1 ? "1 entrada" : `${d.qtd} entradas`;
  const pix = d.qtd - maq;
  return [pix > 0 ? `${pix} no Pix` : "", maq > 0 ? `${maq} na maquininha` : ""].filter(Boolean).join(" e ");
}

/** What is said under the missing value. */
export function apoioDaFalta(aindaPodeCair: boolean, bancos: (string | null)[]): string {
  if (!aindaPodeCair) return "Confira no relatório do dia";
  const lento = bancos.map((b) => ({ b, h: demoraDoBanco(b) })).find((x) => x.h);
  return lento ? `Ainda pode cair (o ${lento.b} demora ~${lento.h} h)` : "Ainda pode cair hoje";
}

/** The warning when the bank shows more than he marked. Nothing is stated as fact:
 *  it may be a sale marked as cash, or one he never tapped. */
export function avisoDaSobra(c: ContaDoDia, ehHoje: boolean): { titulo: string; apoio: string } | null {
  if (c.sobra < 1) return null;
  const titulo = `Confira ${reais(c.sobra)}`;
  if (c.dinheiro < 1) return { titulo, apoio: "Caiu mais do que você marcou. Pode ser venda que ficou sem marcar." };
  return { titulo, apoio: `Caiu mais do que você marcou no Pix e no cartão. Pode ser venda marcada em dinheiro.${ehHoje ? " Ao fechar o dia, digite quanto recebeu em dinheiro." : ""}` };
}

export type TomDoDia = "ok" | "pendente" | "falta" | "sobra" | "sem_leitura";
/** One short status per day in "Seus 7 dias". */
export function statusDoDia(c: ContaDoDia, ehHoje: boolean): { tom: TomDoDia; texto: string } {
  if (c.caiu === null) return { tom: "sem_leitura", texto: "sem leitura" };
  if (c.falta >= 1) return ehHoje ? { tom: "pendente", texto: `${reais(c.falta)} pra cair` } : { tom: "falta", texto: `Faltou ${reais(c.falta)}` };
  if (c.semForma >= 1) return { tom: "pendente", texto: `${reais(c.semForma)} sem forma` };
  if (c.sobra >= 1) return { tom: "sobra", texto: `Confira ${reais(c.sobra)}` };
  return { tom: "ok", texto: "Bateu" };
}
