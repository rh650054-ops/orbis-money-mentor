/* Rick, 25/12/2026: "exclui a carteira de dinheiro de tudo". The X1 counts real sales and is worth points only,
   on the web, Android and iPhone. This keeps deposit, withdrawal, stake and prize code from coming back. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DINHEIRO = /x1_wallet|x1_deposit|x1_withdraw|x1_request_withdraw|x1_mp_payments|x1_mark_paid|mp-criar-deposito|verificar-deposito|stakes_amount|prize_amount|p_stakes: (?!0\b)|p_action: "counter"/;
const arquivos = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? arquivos(p) : /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
});

// consentimento-ia.ts lists the server function that still exists, so that nothing can call it without the consent
describe("X1 without money", () => {
  it("no screen or helper of the app touches the wallet, stakes or prizes of the X1", () => {
    const achados = arquivos("src").filter((p) => !p.includes("integrations/supabase") && !p.endsWith("consentimento-ia.ts")).filter((p) => DINHEIRO.test(readFileSync(p, "utf8")));
    expect(achados).toEqual([]);
  });
});
