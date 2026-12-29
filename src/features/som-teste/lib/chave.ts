/* TEST ONLY (Rick, 29/12/2026: "eu quero mudar o som de venda para esse").
 * On only on Vercel preview links and dev builds: never on the production domains or store apps. */
export const CHAVE_ABRIR = "vant_teste_som_chave";
export const CHAVE_ESCOLHA = "vant_teste_som_escolha";
export type Escolha = "vant" | "video";

export function somTesteLigado(host = typeof location === "undefined" ? "" : location.hostname, dev = import.meta.env.DEV): boolean {
  return dev || host.endsWith(".vercel.app");
}

/** The link's "#som=KEY" opens the encrypted recording. Kept on the phone, so the login or a
 *  reload does not lose it. The fragment is never sent to a server. */
export function chaveDoLink(hash = location.hash): string | null {
  const m = /[#&]som=([\w-]{43})(?:&|$)/.exec(hash);
  try {
    if (m?.[1]) localStorage.setItem(CHAVE_ABRIR, m[1]);
    return m?.[1] ?? localStorage.getItem(CHAVE_ABRIR);
  } catch { return m?.[1] ?? null; }
}

export function lerEscolha(): Escolha {
  try { return localStorage.getItem(CHAVE_ESCOLHA) === "video" ? "video" : "vant"; } catch { return "vant"; }
}
export function guardarEscolha(e: Escolha): void {
  try { localStorage.setItem(CHAVE_ESCOLHA, e); } catch { /* private mode: holds until reload */ }
}
