// VANT — which OpenAI model draws the art of the Estúdio, and what it cost.
// 25/12/2026: gpt-image-1 (23/10/2026), gpt-image-1-mini and gpt-image-1.5 (01/12/2026) are gone
// from the API, and gpt-image-2 leaves on 10/02/2027. Pure rules, tested by the app's vitest suite.

/** ai_limites.imagem_modelo: 3 = gpt-image-2 (today), 4 = 2.6 sunburst, 5 = 2.6 flare.
 *  1 and 2 were the retired models: they and any unknown value get the 2.6 sunburst. */
const POR_CHAVE: Record<number, string> = { 3: "gpt-image-2", 4: "gpt-image-2.6-sunburst", 5: "gpt-image-2.6-flare" };

/** Tried in this order; the next one only when OpenAI refuses the model (400/404). */
export function modelosDeImagem(chave: number): string[] {
  return [...new Set([POR_CHAVE[chave] ?? "gpt-image-2.6-sunburst", "gpt-image-2.6-sunburst", "gpt-image-2"])];
}

export interface UsoImagem { input_tokens?: number; output_tokens?: number; input_tokens_details?: { text_tokens?: number; image_tokens?: number } }

/** US$ of one 1024x1536 image. The 2.6 is charged by what OpenAI says it used (text in 5, image in 8,
 *  image out 30 per million); the table is for gpt-image-2 and for an answer without "usage". */
export function custoDaImagem(modelo: string, qualidade: string, uso?: UsoImagem): number {
  if (modelo.startsWith("gpt-image-2.6") && uso?.output_tokens) {
    const texto = uso.input_tokens_details?.text_tokens ?? 0;
    const imagem = uso.input_tokens_details?.image_tokens ?? Math.max(0, (uso.input_tokens ?? 0) - texto);
    return (texto * 5 + imagem * 8 + uso.output_tokens * 30) / 1e6;
  }
  const tabela: Record<string, number> = modelo.startsWith("gpt-image-2.6")
    ? { low: 0.020, medium: 0.034, high: 0.041 }
    : { low: 0.017, medium: 0.063, high: 0.250 };
  return tabela[qualidade] ?? 0.250;
}
