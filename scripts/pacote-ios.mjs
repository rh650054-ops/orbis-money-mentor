/* iPhone package (App Store rejections 2.5.19, 09/12/2026 and 28/12/2026).
 * The web build copies everything in public/ into dist/, and `cap sync ios` puts dist/ inside the
 * app. public/ also holds the team's web sites (the CRM admin, refunds, the AI vault, the partner page, the
 * survey, the share redirect) — Apple found those files in build 1.0. The second rejection was about code of
 * screens the iPhone app does not have, still compiled into the bundle (site checkout, payment returns, prize).
 *   node scripts/pacote-ios.mjs limpar   → removes the web-only files from dist/ (run after the build)
 *   node scripts/pacote-ios.mjs conferir → fails if any web-only file or code of those screens is in dist/
 *   node scripts/pacote-ios.mjs app <App.app> → the same check on the FINISHED app, every file, the native
 *                                          binaries included, and prints what the app is made of
 * Nothing here hides code: the modules are not compiled (scripts/irmaos-iphone.ts) and this proves it. */
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";

/** Files served at app.vantapp.com.br, never part of the iPhone app. */
export const SO_NO_SITE = [
  /^crm[^/]*\.(html|js)$/, /^parceiro\.(html|js)$/, /^divulgacao\.(html|js)$/, /^pesquisa\.(html|js)$/,
  /^r\.(html|js)$/, /^excluir-conta\.html$/, /^sw\.js$/, /^equipe\//, /^vant-focus-emblema\.png$/, /^robots\.txt$/,
];

/** Names that only exist in code the iPhone app must not have. One hit fails the build. */
export const PROIBIDO = [
  // the site's sale and the payment returns
  "pay.hotmart.com", "consumer.hotmart.com", "hotmart-conciliar", "hotmart-reembolsar", "offDiscount", "vant_checkout_aberto_em",
  "vantapp.com.br/assinar", "assinar_token", "assinatura_caminho", "renovacao_pix", "saida_emergencia", "RENOVAR ASSINATURA",
  "mp-callback", "pb-callback", "mp-connect", "pb-connect", "mp_nao_configurado", "pb_nao_configurado", "carteira_recusou", "/mp/retorno", "/pb/retorno",
  // Pix charges to customers
  "cobranca-criar", "cobrancas_painel", "cobrancas_resumo", "pix_copia_cola", "Pix gerado", "gera o Pix", "Cobrador da V",
  // prizes and contests
  "competition_winners", "get_user_winnings", "Total ganho", "LEVA O PRÊMIO", "premio_resultado", "prize_amount", "entry_fee", "Bilhete dourado", "Desafio Avante",
  "Grande Prêmio", "prêmios mensais", "Prêmios das competições", "COMEÇA 06/07", "Arena Pro", "Arena Elite", "Sala de Competição", "Vision Points", "/competitions", "/bilhete",
  // X1 (duels), its money and the clan
  "x1_wallet", "x1_deposit", "x1_withdraw", "x1_request_withdraw", "x1_mp_payments", "x1_mark_paid", "x1_set_proof", "x1-proofs", "x1_settings", "x1_tesouraria", "x1_negotiate",
  "x1_challenges", "x1_sala", "x1_placar", "x1_lut", "x1_pista", "x1_cinturao", "x1_golpes", "x1_provoca", "x1_oponentes", "x1-btn", "x1-slam", "/x1/", "\"/x1\"", "X1Carteira", "arteira X1", "Chamar pra X1", "PRO X1", "Produtos e X1", "no X1", "X1 vs", "+ X1", "Comprovante do X1", "desafie outros vendedores", "stakes_amount", "money_status",
  "mp-criar-deposito", "verificar-deposito", "valendo dinheiro", "cla_painel", "cla_guerra", "cla_chat", "cla_criar", "cla_entrar", "vant_cla", "/cla/",
  // partners, team tools and test panels
  "indica_painel", "indica_saque", "saque_minimo", "/indica", "parc_fixar", "orbis_ref_coupon", "is_orbis_crm", "crm.html", "ranking_suspeitos", "ranking_whatsapp_lead", "admin_reembolsos", "orbis_conhecimento",
  "conta_teste_zerar", "vant_simular", "vant_cla_teste", "passe-dominio", "aviso_novo_dominio", "/caixa\"", "/admin/*",
  // the site's part of the new start: browser notices, home screen pinning, plans of the site, previous start
  "PushManager", "vant-comeco.json", "comeco_guardar_aviso", "comeco_perguntar", "comeco_config", "ranking_animado", "PODE ME CHAMAR", "Adicionar à Tela de Início", "/bank-connections", "Cansou de anotar",
  // VANT Focus (app blocker)
  "VantFocus", "VANT Focus", "vant-focus", "FamilyControls", "ManagedSettings", "DeviceActivity", "family-controls", "FocoArmazem", "FocoEscudo", "minutos_invalidos",
];

/** What the finished app may carry besides the app itself. */
const EXTENSOES = ["VantQuick.appex"];

export const arquivos = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? arquivos(p) : [p];
});
const nome = (dir, p) => relative(dir, p).replaceAll("\\", "/");

/** Every forbidden file and every forbidden name under `dir`. Binary files are searched too. */
export function procurar(dir, web = dir) {
  const erros = [];
  for (const p of arquivos(dir)) {
    const rel = nome(dir, p);
    if (!relative(web, p).startsWith("..") && SO_NO_SITE.some((r) => r.test(nome(web, p)))) erros.push(`web-only file in the package: ${rel}`);
    const conteudo = readFileSync(p);
    for (const t of PROIBIDO) if (conteudo.includes(t) || rel.includes(t)) erros.push(`"${t}" found in ${rel}`);
  }
  return erros;
}

/** The page's comments are notes for the team: the site keeps them, the app does not carry them. */
const semComentarios = (html) => html.replace(/[ \t]*<!--[\s\S]*?-->\r?\n?/g, "");

const fim = (erros, ok) => {
  if (erros.length) { console.error(`pacote-ios: FAILED\n  ${erros.join("\n  ")}`); process.exit(1); }
  console.log(ok);
};

const [, chamado = "", modo, onde] = process.argv;
if (basename(chamado) === "pacote-ios.mjs") {
  const DIST = onde ?? "dist";
  if (modo === "limpar") {
    const fora = arquivos(DIST).filter((p) => SO_NO_SITE.some((r) => r.test(nome(DIST, p))));
    for (const p of fora) rmSync(p);
    const pagina = join(DIST, "index.html");
    if (existsSync(pagina)) writeFileSync(pagina, semComentarios(readFileSync(pagina, "utf8")));
    console.log(`pacote-ios: ${fora.length} web-only file(s) removed from ${DIST}/`);
  } else if (modo === "conferir") {
    fim(procurar(DIST), `pacote-ios: OK — ${arquivos(DIST).length} files, no web-only file and none of the ${PROIBIDO.length} forbidden names`);
  } else if (modo === "app" && onde) {
    const web = join(onde, "public"), todos = arquivos(onde);
    const erros = procurar(onde, web);
    const plugins = existsSync(join(onde, "PlugIns")) ? readdirSync(join(onde, "PlugIns")) : [];
    for (const x of plugins) if (!EXTENSOES.includes(x)) erros.push(`extension that is not part of the app: ${x}`);
    if (!existsSync(join(web, "index.html"))) erros.push("public/index.html not found: this is not the finished app");
    const js = todos.filter((p) => p.endsWith(".js"));
    const rotas = new Set(js.flatMap((p) => [...readFileSync(p, "utf8").matchAll(/path:\s*["`](\/[^"`]*|\*)["`]/g)].map((m) => m[1])));
    console.log(`files: ${todos.length} (${js.length} .js, ${todos.filter((p) => /\.(png|jpe?g|webp|svg|gif)$/.test(p)).length} images)`);
    console.log(`extensions: ${plugins.join(", ") || "none"}`);
    console.log(`addresses: ${[...rotas].sort().join("  ")}`);
    console.log(`list of files:\n  ${todos.map((p) => nome(onde, p)).sort().join("\n  ")}`);
    fim(erros, `pacote-ios: OK — the finished app has none of the ${PROIBIDO.length} forbidden names, ${plugins.length} extension(s)`);
  } else {
    console.error("usage: node scripts/pacote-ios.mjs limpar|conferir [dist] | app <App.app>"); process.exit(2);
  }
}
