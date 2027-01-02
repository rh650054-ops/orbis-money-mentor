/* Copy for the Pro showcase: benefits (names agreed with Rick, 24/10/2026) and the 3 plans. */
import { ECONOMIA_ANUAL } from "@/components/conectar/pro-lib";

export const RECURSOS_PRO: { ic: string; nome: string; linha: string }[] = [
  { ic: "🏦", nome: "Vendas Conectadas", linha: "O que caiu, o que está a caminho e o que virou calote." },
  { ic: "💬", nome: "Cobrador da VANT", linha: "A VANT gera o Pix e a cobrança vai pelo seu WhatsApp." },
  { ic: "📅", nome: "Contas em Dia", linha: "Seu aluguel vence dia 10. Você sabe quanto separar hoje." },
  { ic: "📦", nome: "Estoque e Lucro", linha: "Quanto cada produto coloca no seu bolso." },
  { ic: "📍", nome: "Caça-Sinal", linha: "Os melhores pontos pra vender perto de você." },
  { ic: "✨", nome: "VANT IA", linha: "Dicas pra vender mais e o adesivo da sua marca." },
];

export type Plano = "essencial" | "mensal" | "anual";
/** Cheapest first, each one with everything of the one before (Rick, 02/01/2027). */
export const ORDEM: Plano[] = ["essencial", "mensal", "anual"];

interface DadosPlano {
  nome: string; frase: string; preco: string; cta: string; rodape: string;
  /** banks included */
  bancos: number;
  /** what is charged when it is not the monthly price shown */
  cobranca?: { valor: string; economia: string };
  /** the plan it builds on, shown first and muted */
  inclui?: string;
  itens: string[];
}
export const PLANOS: Record<Plano, DadosPlano> = {
  essencial: { nome: "Essencial", frase: "Você lança, a VANT organiza", preco: "R$ 29,90", bancos: 0, cta: "Assinar o Essencial", rodape: "R$ 29,90 por mês",
    itens: ["Meta e cronômetro do dia", "Ranking com vendedores do Brasil", "Relatório: vendeu, gastou e sobrou", "Comunidade no WhatsApp e no app"] },
  mensal: { nome: "Pro Mensal", frase: "O banco trabalha pra você", preco: "R$ 49,90", bancos: 1, cta: "Assinar o Pro Mensal", rodape: "R$ 49,90 por mês · cancela quando quiser",
    inclui: "Tudo do Essencial",
    itens: ["A VANT mostra o Pix que caiu e o que falta", "Comprovante de renda e selo no ranking", "Contas em Dia: quanto separar hoje", "Lucro de cada produto e Caça-Sinal", "VANT IA pra vender mais"] },
  anual: { nome: "Pro Anual", frase: "O app e o nosso time com você", preco: "R$ 34,90", bancos: 2, cta: "Assinar o Pro Anual", rodape: "R$ 418,80 no ano · dá R$ 34,90 por mês",
    cobranca: { valor: "R$ 418,80 no ano", economia: `R$ ${ECONOMIA_ANUAL} a menos` },
    inclui: "Tudo do Pro Mensal",
    itens: ["VANT IA sem limite", "Call de 20 min com o time pra deixar tudo pronto", "Call de network todo mês com o Rick e o Mohamed"] },
};
