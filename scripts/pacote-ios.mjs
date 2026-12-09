/* iPhone package (App Store rejection 2.5.19, 09/12/2026).
 * The web build copies everything in public/ into dist/, and `cap sync ios` puts dist/ inside the
 * app. public/ also holds the team's web sites (the CRM admin with the X1 wallet, refunds and the AI
 * vault, the partner page, the survey, the share redirect) — Apple found those files in build 1.0.
 *   node scripts/pacote-ios.mjs limpar   → removes the web-only files from dist/ (run after the build)
 *   node scripts/pacote-ios.mjs conferir → fails if any web-only file or legacy X1 money code is in dist/
 * Nothing here hides code: the files are deleted from the package and the check proves it. */
import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const DIST = process.argv[3] ?? "dist";

/** Team web sites served at app.vantapp.com.br, never part of the iPhone app. */
export const SO_NO_SITE = [
  /^crm[^/]*\.(html|js)$/, /^parceiro\.(html|js)$/, /^divulgacao\.(html|js)$/, /^pesquisa\.(html|js)$/,
  /^r\.(html|js)$/, /^excluir-conta\.html$/, /^sw\.js$/, /^equipe\//,
];

/** Code that must not exist in the iPhone package (legacy X1 money, X1 itself, competitions, affiliate payouts). */
export const PROIBIDO = [
  "x1_wallets", "x1_wallet_transactions", "x1_deposit", "x1_withdraw", "x1_mp_payments", "x1_negotiate",
  "x1_challenges", "x1_sala", "x1_placar", "X1Carteira", "carteira X1", "admin_reembolsos", "hotmart-reembolsar",
  "orbis_conhecimento", "indica_painel", "indica_saque", "saque_minimo", "Chamar pra X1", "entry_fee",
  "Arena Pro", "Sala de Competição", "valendo dinheiro", "Produtos e X1", "no X1", "X1 vs", "+ X1", "Comprovante do X1", "desafie outros vendedores", "Bilhete dourado", "Desafio Avante", "premio_resultado", "Grande Prêmio", "prêmios mensais", "Prêmios das competições", "COMEÇA 06/07",
];

const arquivos = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? arquivos(p) : [p];
});

const modo = process.argv[2];
if (modo === "limpar") {
  const fora = arquivos(DIST).filter((p) => SO_NO_SITE.some((r) => r.test(relative(DIST, p).replaceAll("\\", "/"))));
  for (const p of fora) rmSync(p);
  console.log(`pacote-ios: ${fora.length} web-only file(s) removed from ${DIST}/`);
} else if (modo === "conferir") {
  const erros = [];
  for (const p of arquivos(DIST)) {
    const rel = relative(DIST, p).replaceAll("\\", "/");
    if (SO_NO_SITE.some((r) => r.test(rel))) erros.push(`web-only file in the package: ${rel}`);
    if (!/\.(js|html|css|json|txt|webmanifest|svg)$/.test(rel)) continue;
    const txt = readFileSync(p, "utf8");
    for (const t of PROIBIDO) if (txt.includes(t)) erros.push(`"${t}" found in ${rel}`);
  }
  if (erros.length) { console.error(`pacote-ios: FAILED\n  ${erros.join("\n  ")}`); process.exit(1); }
  console.log(`pacote-ios: OK — ${arquivos(DIST).length} files, no web-only file and no legacy X1 money code`);
} else {
  console.error("usage: node scripts/pacote-ios.mjs limpar|conferir [dist]"); process.exit(2);
}
