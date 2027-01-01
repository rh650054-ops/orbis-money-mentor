/* The words of the calls. They stay on the phone (the push comes empty), each one valid from its own
   moment on; the server decides if and when to call. */
import type { AvisoNaHora } from "@/features/comeco";
import type { Volta } from "../types";

const inicioDoDia = (dia: string, mais = 0) => Date.parse(`${dia}T00:00:00-03:00`) + mais;
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
export const nomeDoDia = (dow: number) => SEMANA[dow] ?? "";
/** "segunda", from a date. Noon UTC: no timezone can move the day. */
export const semanaDe = (dia: string) => nomeDoDia(new Date(`${dia}T12:00:00Z`).getUTCDay());
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export const unidades = (n: number, nome: string | null) => `${n} ${nome ?? (n === 1 ? "unidade" : "unidades")}`;

/** The last call shows something that is theirs: the goods stopped or, without that, the best day. */
function setimo(v: Volta): { titulo: string; corpo: string } {
  const m = v.mercadoria;
  if (m) return { titulo: `${unidades(m.unidades, m.nome)} ${m.unidades === 1 ? "parado" : "parados"} com você`, corpo: "Uma tarde boa e isso vira dinheiro." };
  if (v.melhor_dia) return { titulo: `${maiuscula(nomeDoDia(v.melhor_dia.dia))} é o seu melhor dia`, corpo: "Toca pra ver o que está te esperando." };
  return { titulo: "Suas vendas estão guardadas", corpo: "Toca pra ver o que está te esperando." };
}

export function textosDaVolta(v: Volta): AvisoNaHora[] {
  const lista: AvisoNaHora[] = [{ desde: 0, titulo: "Tudo certo por aí?", corpo: "Toca pra dizer quando você volta.", url: "/volta" }];
  if (v.terceiro) lista.push({ desde: inicioDoDia(v.terceiro), titulo: "3º dia sem vender. Tudo certo?", corpo: "Toca pra dizer quando você volta.", url: "/volta" });
  if (v.setimo) lista.push({ desde: inicioDoDia(v.setimo), ...setimo(v), url: "/volta" });
  // one second later: if the marked day is also the 7th, the marked day wins
  if (v.volta) lista.push({ desde: inicioDoDia(v.volta.dia, 1000), titulo: "Hoje é o dia que você marcou", corpo: `Você volta às ${v.volta.hora}h. Toca pra abrir o DEFCON.`, url: "/defcon" });
  return lista.sort((a, b) => a.desde - b.desde);
}

/** What Início shows. "nada" = the card does not exist and the queue goes on as it is today. */
export type Momento = "nada" | "combinado" | "hoje" | "parou" | "esperando";
export function momento(v: Volta | null | undefined): Momento {
  if (!v || v.parado === 0 || v.parada) return "nada";
  if (v.volta && v.volta.dia > v.hoje) return "combinado";
  if (v.volta?.dia === v.hoje) return "hoje";
  return v.parado >= 7 ? "esperando" : v.parado >= 3 ? "parou" : "nada";
}
/** Said "dei uma parada" or marked a day ahead: nothing in the app asks for a sale until then. */
export const emSilencio = (v: Volta | null | undefined) => !!v && v.parado > 0 && (v.parada || (v.volta != null && v.volta.dia > v.hoje));
