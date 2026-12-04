/* Greeting of the Resumo header: the same rules as the Início header (HeaderV9). */
export function saudacao(agora = new Date()): string {
  const h = Number(agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));
  return h >= 5 && h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/** Only the first name; an all-lowercase name gets its first letter up ("rick" → "Rick"). */
export function primeiroNome(nome: string | null | undefined): string {
  const cru = (nome || "").trim().split(/\s+/)[0] || "";
  if (!cru) return "";
  return cru === cru.toLowerCase() ? cru.charAt(0).toUpperCase() + cru.slice(1) : cru;
}
