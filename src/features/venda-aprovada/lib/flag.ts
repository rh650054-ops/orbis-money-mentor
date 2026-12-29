/* Test switch (Rick, 17/12/2026: "não sobe ainda, deixa só pra teste").
 * On by itself only on Vercel preview links (*.vercel.app) or a dev build. Anywhere else (the
 * production domains, the store apps) it stays off unless the phone has the test key set,
 * which the "?teste=venda-aprovada" link does once. */
export const CHAVE_TESTE = "vant_teste_venda_aprovada";

export function testeVendaAprovadaLigado(host = typeof location === "undefined" ? "" : location.hostname, dev = import.meta.env.DEV): boolean {
  try {
    if (typeof location !== "undefined") {
      const q = new URLSearchParams(location.search).get("teste");
      if (q === "venda-aprovada") localStorage.setItem(CHAVE_TESTE, "1");
      if (q === "desligar") localStorage.removeItem(CHAVE_TESTE);
    }
    if (localStorage.getItem(CHAVE_TESTE) === "1") return true;
  } catch { /* private mode: falls back to the host */ }
  return dev || host.endsWith(".vercel.app");
}
