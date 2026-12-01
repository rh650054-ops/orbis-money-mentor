import type { TipoPix } from "../types";

export const TIPOS_PIX: { id: TipoPix; nome: string; dica: string }[] = [
  { id: "cpf", nome: "CPF", dica: "000.000.000-00" },
  { id: "celular", nome: "Celular", dica: "(11) 99999-9999" },
  { id: "email", nome: "E-mail", dica: "voce@email.com" },
  { id: "cnpj", nome: "CNPJ", dica: "00.000.000/0000-00" },
  { id: "aleatoria", nome: "Chave aleatória", dica: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" },
];

/** Same rule the server applies (indica_pedir_saque); here only to warn before sending. */
export function pixValido(tipo: TipoPix, chave: string): boolean {
  const d = chave.replace(/\D/g, "");
  const c = chave.trim().toLowerCase();
  switch (tipo) {
    case "cpf": return d.length === 11;
    case "cnpj": return d.length === 14;
    case "celular": return d.length >= 10 && d.length <= 13;
    case "email": return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c);
    case "aleatoria": return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(c);
  }
}

/** The text that goes with the link. No promise of earnings, no price. */
export function mensagemConvite(link: string): string {
  return `Eu uso a VANT pra organizar minhas vendas, metas e lucro do dia. Cria sua conta pelo meu link: ${link}`;
}
