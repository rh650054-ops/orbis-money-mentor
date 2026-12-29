/* What shows after "Finalizar dia", and the sums of the offers. Pure: the numbers come from comeco_resumo(). */
import { ALVO_IOS } from "@/shared/lib/alvo";
import type { ItemDoDia } from "../components/pecas";
import type { ResumoComeco } from "../types";
import { reais } from "./dias";
import { emVendas, quantasVendas } from "./plano-do-comeco";

export type TelaDepois = "dia1" | "oferta" | "ultimo" | "hora";

/** One screen at most. The main offer only comes at the end of the 2nd day with sales. */
export function telaDepoisDoDia(r: ResumoComeco | null): TelaDepois | null {
  if (!r || r.assinante || r.vendido_hoje <= 0) return null;
  if (r.dias_vendidos === 2) return "oferta";
  if (r.fim && r.hoje >= r.fim) return "ultimo";
  return r.dias_vendidos === 1 ? "dia1" : "hora";
}

/** Half or more of the sales on Pix: the bank of the Pro is what helps; otherwise the Essencial. */
export const planoInicial = (r: ResumoComeco): "mensal" | "essencial" => (r.vendas > 0 && r.no_pix * 2 >= r.vendas ? "mensal" : "essencial");
export const vendaMedia = (r: ResumoComeco) => (r.vendas > 0 ? r.vendido / r.vendas : 0);

/** The best hour of the days sold so far; null with too little to say it. */
export function melhorHora(r: ResumoComeco): number | null {
  if (r.vendas < 3 || r.horas.length < 2) return null;
  return r.horas.reduce((a, b) => (b.total > a.total ? b : a)).hora;
}

export interface ContextoDoDia { diaria: number; lugarAntes: number | null; abriu: readonly string[]; temPlano: boolean }

/** Day 2: what to do and what to try (Rick, 27/12/2026). */
export function listaDoDia(r: ResumoComeco, c: ContextoDoDia): { fazer: ItemDoDia[]; testar: ItemDoDia[] } {
  const passou = c.lugarAntes != null && r.lugar != null && r.lugar < c.lugarAntes;
  const media = vendaMedia(r);
  const pix = r.no_pix > 0 && c.temPlano;
  return {
    fazer: [
      { id: "meta", titulo: `Vender ${reais(c.diaria)}`, feito: r.vendido_hoje >= c.diaria,
        texto: r.vendido_hoje > 0 ? `já foram ${reais(r.vendido_hoje)}` : media > 0 ? `umas ${emVendas(quantasVendas(c.diaria, media))} de ${reais(media)}` : "a sua meta do dia" },
      { id: "ranking", titulo: "Passar o próximo", feito: passou, texto: r.lugar != null ? `você está em ${r.lugar}º no ranking` : "cada venda te sobe no ranking" },
    ],
    testar: [
      { id: "sinal", titulo: "Caça-Sinal", texto: "Antes de sair: onde mais vendem", rota: "/spot-finder", feito: c.abriu.includes("sinal") },
      { id: "abordagem", titulo: "Marcar as abordagens", texto: "Vendendo: quantas viram venda", feito: r.abordagens_hoje > 0 },
      !ALVO_IOS && pix ? { id: "banco", titulo: "Ver o banco conferir o Pix", texto: "Prévia do VANT Pro", rota: "/bank-connections", feito: c.abriu.includes("banco") }
        : { id: "relatorio", titulo: "Abrir seu relatório", texto: "Quanto vendeu, gastou e sobrou", rota: "/insights", feito: c.abriu.includes("relatorio") },
    ],
  };
}
