/* Opens the REAL iPhone bundle in a browser that says it is an iPhone, with a made-up server and a made-up
 * App Store (no real account, no network): who gets in, what every address shows, and that nothing of the
 * screens that left is written on any of them. usage: node scripts/abrir-iphone.mjs <dist> [folder for pictures] */
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const [, , DIST = "dist", FOTOS] = process.argv;
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const TIPO = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".webmanifest": "application/json" };
const casa = createServer((q, r) => {
  const p = join(DIST, decodeURIComponent(new URL(q.url, "http://x").pathname)), f = existsSync(p) && extname(p) ? p : join(DIST, "index.html");
  r.setHeader("content-type", TIPO[extname(f)] ?? "application/octet-stream"); r.end(readFileSync(f));
});
await new Promise((ok) => casa.listen(0, ok));
const URL_APP = `http://localhost:${casa.address().port}`;

const ROTAS = [...new Set([...readFileSync("src/app/router.ios.tsx", "utf8").matchAll(/<Route\s+path="(\/[^"*:]*)"/g)].map((m) => m[1]))];
const FORA = ["/x1", "/cla", "/competitions", "/indica", "/cobrar", "/mp/retorno", "/assinar", "/payment", "/admin/x", "/caixa", "/bilhete", "/transactions"];
const PROIBIDO = /hotmart|\bX1\b|\bclã|pr[êe]mio|total ganho|vant focus|carteira|cobrador|mercado pago conect|vision points|competiç|indique e ganhe/i;
const LEGAL = ["/termos", "/privacidade"]; // the legal texts name Hotmart: whoever bought on the site pays there

const dia = (n) => new Date(Date.now() + n * 864e5).toISOString();
const hojeBR = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const PLANO = (id, nome, preco, unidade) => ({ id, nome, descricao: nome, preco, precoFormatado: `R$ ${preco.replace(".", ",")}`, moeda: "BRL", grupo: "vant", periodo: { unidade, valor: 1 } });
const PRODUTOS = [PLANO("app.vant.vendas.essencial.mensal", "Essencial", "29.90", "mes"), PLANO("app.vant.vendas.pro.mensal", "Pro mensal", "49.90", "mes"), PLANO("app.vant.vendas.pro.anual", "Pro anual", "419.90", "ano")];
const CONTAS = {
  "assina pelo site": { perfil: { plan_status: "active" }, sub: { provider: "hotmart", status: "active", grace_until: dia(20), hotmart_subscription_id: "x" }, oferta: { plano: "bloqueado", motivo: "hotmart_ativa", apple: null, banco: "bloqueado" }, pro: true },
  "assina pela Apple": { perfil: { plan_status: "active" }, sub: { provider: "apple", status: "active", grace_until: dia(5) }, oferta: { plano: "trocar", motivo: null, apple: { produto: "app.vant.vendas.pro.mensal", renova: true, ate: dia(5) }, banco: "bloqueado" }, pro: true },
  "conta nova": { novo: true, marca: true, perfil: { plan_status: "trial", is_trial_active: true, trial_start: hojeBR(0), trial_end: hojeBR(3), created_at: dia(0), onboarding_completed: false, onboarding_step: 0 }, sub: null, oferta: { plano: "livre", motivo: null, apple: null, banco: "sem_plano" }, pro: false },
  "conta nova, chave do servidor desligada": { novo: true, marca: false, perfil: { plan_status: "trial", is_trial_active: true, trial_start: hojeBR(0), trial_end: hojeBR(3), created_at: dia(0), onboarding_completed: false, onboarding_step: 0 }, sub: null, oferta: { plano: "livre", motivo: null, apple: null, banco: "sem_plano" }, pro: false },
  ...Object.fromEntries([true, false].map((marca) => [`conta nova que parou no meio, chave ${marca ? "ligada" : "desligada"}`, { novo: true, marca, produto: { id: "p1", sale_price: 15 }, perfil: { plan_status: "trial", is_trial_active: true, trial_start: hojeBR(0), trial_end: hojeBR(3), created_at: dia(0), onboarding_completed: false, onboarding_step: 2 }, sub: null, oferta: { plano: "livre", motivo: null, apple: null, banco: "sem_plano" }, pro: false }])),
  "teste novo acabou, nunca vendeu": { resumo: { vendido: 0, dias_vendidos: 0, pode_dia_extra: true }, perfil: { plan_status: "expired", trial_end: hojeBR(-1), created_at: dia(-0.5) }, sub: null, oferta: { plano: "livre", motivo: null, apple: null, banco: "sem_plano" }, pro: false },
  "teste novo acabou, vendeu": { resumo: { vendido: 480, dias_vendidos: 2, vendas: 40, pode_dia_extra: false }, perfil: { plan_status: "expired", trial_end: hojeBR(-1), created_at: dia(-0.5) }, sub: null, oferta: { plano: "livre", motivo: null, apple: null, banco: "sem_plano" }, pro: false },
  "a hora acabou com o app fechado": { defcon: true, perfil: { plan_status: "active" }, sub: { provider: "apple", status: "active", grace_until: dia(5) }, oferta: { plano: "trocar", motivo: null, apple: { produto: "app.vant.vendas.pro.mensal", renova: true, ate: dia(5) }, banco: "bloqueado" }, pro: true },
  ...Object.fromEntries([["ia", "2026-11-26"], ["termos", "2026-07-28"], ["ia, com planejamento", "2026-11-26", { monthly_goal: 4200, base_daily_goal: 140, weekly_goal: 980, goal_hours: 8, weekly_work_days: 7 }]].map(([qual, aceito, plano]) => [`telas de permissão: ${qual}`, { semIa: true, perfil: { plan_status: "active", termos_aceitos_versao: aceito, ...plano }, sub: { provider: "apple", status: "active", grace_until: dia(5) }, oferta: { plano: "trocar", motivo: null, apple: { produto: "app.vant.vendas.pro.mensal", renova: true, ate: dia(5) }, banco: "bloqueado" }, pro: true }])),
  "teste acabou, sem plano": { perfil: { plan_status: "expired", is_trial_active: false, trial_end: "2026-01-04" }, sub: null, oferta: { plano: "livre", motivo: null, apple: null, banco: "sem_plano" }, pro: false },
};

// a DEFCON whose 1st hour ended 9 seconds before the app is opened
const inicioDaHora = new Date(Date.now() - 3609e3).toISOString(), uidTeste = "11111111-1111-4111-8111-111111111111";
const DEFCON = {
  daily_goal_plans: [{ id: "plano", user_id: uidTeste, date: hojeBR(0), daily_goal: 900 }],
  challenge_sessions: [{ id: "sessao", user_id: uidTeste, date: hojeBR(0), status: "active", current_block_index: 0, total_blocks: 3, daily_goal: 900, total_sold: 372, started_at: inicioDaHora, ended_at: null, totais_servidor: true }],
  hourly_goal_blocks: [0, 1, 2].map((i) => ({ id: `bloco${i}`, plan_id: "plano", user_id: uidTeste, hour_index: i, hour_label: `${11 + i}h`, target_amount: 300, achieved_amount: i ? 0 : 372, is_completed: false, valor_dinheiro: i ? 0 : 140, valor_cartao: 0, valor_pix: i ? 0 : 232, valor_calote: 0, valor_gorjeta: 0, timer_status: i ? "idle" : "running", timer_started_at: i ? null : inicioDaHora })),
  challenge_blocks: [{ session_id: "sessao", block_index: 0, approaches_count: 41, sales_count: 17 }],
};

const navegador = await chromium.launch({ channel: "chrome" });
const falhas = [], anotar = (ok, texto) => { console.log(`${ok ? "ok  " : "FAIL"} ${texto}`); if (!ok) falhas.push(texto); };

async function entrar(nome) {
  const c = CONTAS[nome], ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "pt-BR", timezoneId: "America/Sao_Paulo", serviceWorkers: "block" });
  const chamadas = [], erros = [];
  let respostaIa = null; // what the person answered about the AI
  let combinado = null; // what the made-up server keeps about the marked day; "novo" and the key follow the server's switch
  const estado = () => ({ pode_marcar: c.marca && !combinado, novo: c.marca, hoje: hojeBR(0), cadastro: hojeBR(0), fim: hojeBR(3), chave: c.marca ? "BExemplo" : null, combinado });
  const perfil = { user_id: "11111111-1111-4111-8111-111111111111", nickname: "Teste", email: "teste@exemplo.com", phone: "11900000000", city: "Cotia", state: "SP", is_demo: false, billing_exempt: false, is_trial_active: false, trial_end: null,
    created_at: dia(-300), onboarding_completed: true, onboarding_step: 99, termos_aceitos_em: dia(-1), termos_aceitos_versao: "2099-01-01", email_confirmado_em: dia(-300), avatar_url: null, ranking_oculto: false, show_instagram: false, show_whatsapp: false, show_city: true, must_change_password: false, ...c.perfil };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), fim = Math.floor(Date.now() / 1000) + 86400;
  const usuario = { id: perfil.user_id, aud: "authenticated", role: "authenticated", email: perfil.email, email_confirmed_at: dia(-300), created_at: perfil.created_at, user_metadata: {}, app_metadata: {} };
  const sessao = { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: usuario.id, exp: fim, role: "authenticated", aud: "authenticated" })}.x`, refresh_token: "r", token_type: "bearer", expires_in: 86400, expires_at: fim, user: usuario };
  await ctx.addInitScript(({ sessao, produtos, uid }) => {
    localStorage.setItem("sb-exemplo-auth-token", JSON.stringify(sessao));
    localStorage.setItem("vant_boas_vindas_v1", "1");
    localStorage.setItem(`orbis_tour_celebrado_${uid}`, "1");
    window.webkit = { messageHandlers: { bridge: { postMessage() {} } } };
    const metodos = { VantStorekit: ["podePagar", "produtos", "comprar", "concluir", "pendentes", "direitos", "sincronizar", "gerenciar"] };
    window.__loja = [];
    window.Capacitor = {
      PluginHeaders: Object.entries(metodos).map(([name, m]) => ({ name, methods: [...m.map((x) => ({ name: x, rtype: "promise" })), { name: "addListener", rtype: "callback" }, { name: "removeListener" }] })),
      nativePromise: async (p, m) => { window.__loja.push(`${p}.${m}`); return { podePagar: { pode: true }, produtos: { produtos }, pendentes: { transacoes: [] }, direitos: { transacoes: [] } }[m] ?? {}; },
      nativeCallback: () => "1",
    };
  }, { sessao, produtos: PRODUTOS, uid: usuario.id });
  const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*", "content-range": "0-0/0" };
  await ctx.route((u) => u.origin !== URL_APP, async (r) => {
    const q = r.request(), u = new URL(q.url());
    if (!u.host.startsWith("exemplo.")) return r.abort();
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
    const nomeServ = u.pathname.replace("/rest/v1/", "").replace("/functions/v1/", "fn:"); chamadas.push(nomeServ);
    let v = u.pathname.includes("/rpc/") ? null : [];
    if (u.pathname.startsWith("/auth/")) v = usuario;
    else if (nomeServ.startsWith("fn:")) v = {};
    else if (nomeServ === "profiles") v = [perfil];
    else if (nomeServ === "consentimento_ia") v = respostaIa ? [respostaIa] : c.semIa ? [] : [{ permitido: true, versao: "2026-11-28", texto_lido: "2027-01-01" }];
    else if (nomeServ === "rpc/responder_consentimento_ia") { const p = q.postDataJSON(); respostaIa = { permitido: p.p_permitido, versao: "2026-11-28", texto_lido: p.p_versao }; }
    else if (nomeServ === "products" && c.produto) v = [c.produto];
    else if (nomeServ === "subscriptions") v = c.sub ? [c.sub] : [];
    else if (nomeServ === "rpc/assinatura_apple_oferta") v = c.oferta;
    else if (nomeServ === "rpc/orbis_pro_status") v = [{ pro: c.pro, origem: c.pro ? c.sub.provider : null, ate: dia(20), bancos: 0, verificado: false }];
    else if (nomeServ === "rpc/vant_acesso") v = { plano: c.pro ? "pro" : "sem_plano", recursos_pro: c.pro, mentor_limite: 50, mentor_hoje: 0 };
    else if (c.defcon && DEFCON[nomeServ]) { const d = u.searchParams.get("date"); v = d && d.startsWith("eq.") && d !== `eq.${hojeBR(0)}` ? [] : DEFCON[nomeServ]; }
    else if (nomeServ === "rpc/is_orbis_admin") v = false;
    else if (nomeServ === "rpc/comeco_marcar" || nomeServ === "rpc/comeco_agora") { const p = q.postDataJSON(); combinado = { dia: p.p_dia ?? hojeBR(0), hora: p.p_hora, tem_aviso: false }; v = estado(); }
    else if (nomeServ === "rpc/comeco_estado" && c.novo) v = estado();
    else if (nomeServ === "rpc/comeco_resumo" && (c.resumo || c.marca)) v = { hoje: hojeBR(0), fim: perfil.trial_end, assinante: false, dias_vendidos: 0, vendido: 0, vendido_hoje: 0, gasto: 0, gasto_hoje: 0, vendas: 0, no_pix: 0, abordagens_hoje: 0, lugar: null, horas: [], pode_dia_extra: false, ...c.resumo };
    if ((q.headers().accept ?? "").includes("pgrst.object") && Array.isArray(v)) {
      if (!v.length) return r.fulfill({ status: 406, headers: cab, contentType: "application/json", body: JSON.stringify({ code: "PGRST116", details: "The result contains 0 rows", message: "no rows" }) });
      v = v[0];
    }
    return r.fulfill({ status: 200, headers: cab, contentType: "application/json", body: JSON.stringify(v) });
  });
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  const abrir = async (rota) => {
    erros.length = 0;
    await pg.goto(URL_APP + rota, { waitUntil: "domcontentloaded" });
    await pg.waitForFunction(() => (document.getElementById("root")?.innerText ?? "").trim().length > 20, null, { timeout: 8000 }).catch(() => undefined);
    await pg.waitForTimeout(500);
    return (await pg.evaluate(() => document.body.innerText)).trim();
  };
  const foto = async (n) => { if (FOTOS) await pg.screenshot({ path: join(FOTOS, `${n}.png`) }); if (FOTOS && /^(hora|perm)-/.test(n)) await pg.screenshot({ path: join(FOTOS, `${n}.jpg`), type: "jpeg", quality: 60, fullPage: n.startsWith("hora-") }); };
  return { ctx, pg, abrir, foto, chamadas, erros };
}

const PAREDE = /Já paguei, verificar acesso/;
async function conta(nome, tarefa) { const s = await entrar(nome); console.log(`\n== ${nome}`); try { await tarefa(s); } catch (e) { anotar(false, `${nome}: ${e.message.replace(/\s+/g, " ").slice(0, 700)}`); } await s.ctx.close(); }

for (const rodar of [
  () => conta("assina pelo site", async ({ pg, abrir, foto, chamadas, erros }) => {
    let t = await abrir("/"); await foto("inicio");
    anotar(!PAREDE.test(t) && t.length > 60, `plan of the site: the home opens (${t.length} letters), no plans screen in front`);
    for (const r of ROTAS) {
      t = await abrir(r);
      const achou = LEGAL.includes(r) ? null : PROIBIDO.exec(t);
      anotar(!achou && !PAREDE.test(t) && !erros.length && t.length > 10, `${r} ${t.length} letters${achou ? ` SAYS "${achou[0]}"` : ""}${erros.length ? ` ERROR ${erros[0]}` : ""} | ${t.replace(/\s+/g, " ").slice(0, 90)}`);
      if (["/my-account", "/ranking", "/verificar", "/rewards", "/planos"].includes(r)) await foto(`site${r.replaceAll("/", "-")}`);
    }
    t = await abrir("/my-account");
    anotar(/assinou fora do app do iPhone/.test(t) && !/Gerenciar assinatura/.test(t), "plan of the site: 'Seu plano' says it was bought outside, with no link");
    for (const r of FORA) { t = await abrir(r); anotar(/404|não encontrad|not found/i.test(t), `${r} does not exist: ${t.replace(/\s+/g, " ").slice(0, 60)}`); }
    const ruins = [...new Set(chamadas)].filter((x) => /x1_|cla_|compet|cobrancas$|indica|renovacao|assinatura_caminho|mp-callback|hotmart/.test(x));
    anotar(!ruins.length, `calls to the server: ${new Set(chamadas).size} kinds, none of a screen that left ${ruins.join(" ")}`);
    void pg;
  }),
  () => conta("assina pela Apple", async ({ pg, abrir, foto }) => {
    let t = await abrir("/");
    anotar(!PAREDE.test(t) && t.length > 60, "plan of Apple: the home opens, no plans screen in front");
    t = await abrir("/my-account"); await foto("apple-my-account");
    await pg.waitForTimeout(700);
    console.log(`     ${(/SEU PLANO[\s\S]{0,160}/.exec(await pg.evaluate(() => document.body.innerText)) ?? [t.slice(0, 200)])[0].replace(/\s+/g, " ")}`);
    await pg.getByRole("button", { name: "Gerenciar assinatura" }).first().dispatchEvent("click", undefined, { timeout: 5000 });
    anotar((await pg.evaluate(() => window.__loja)).includes("VantStorekit.gerenciar"), "plan of Apple: 'Gerenciar assinatura' opens Apple's management");
  }),
  ...["conta nova", "conta nova, chave do servidor desligada"].map((nome) => () => conta(nome, async ({ pg, abrir, foto, chamadas, erros }) => {
    const marca = CONTAS[nome].marca, tocar = (n) => pg.getByRole("button", { name: n }).first().click({ timeout: 5000 });
    const ler = async () => { await pg.waitForTimeout(700); return (await pg.evaluate(() => document.body.innerText)).trim(); };
    let t = await abrir("/onboarding-novo"); await foto(`comeco-${marca}-1`);
    anotar(!PROIBIDO.test(t) && t.length > 40, `new start opens | ${t.replace(/\s+/g, " ").slice(0, 120)}`);
    await tocar("Mentos"); await tocar("R$ 10"); await tocar("CONTINUAR"); t = await ler();
    anotar(/Meta do mês/i.test(t), "new start: the plan comes after the product"); await foto(`${marca ? "hora-3-meta" : "comeco-false-2"}`);
    await tocar("SALVAR MEU PLANO"); t = await ler(); await foto(`comeco-${marca}-3`);
    if (marca) {
      anotar(/vai vender\?/.test(t) && !/te chamo/.test(t), "new start: asks the day and promises no notice");
      await tocar(/^Amanhã/); t = await ler();
      anotar(chamadas.includes("rpc/comeco_marcar"), "new start: the day goes to the server");
    }
    anotar(pg.url().includes("/defcon?treino=1") && !erros.length, `new start: ends in the practice run ${erros[0] ?? ""} | ${t.replace(/\s+/g, " ").slice(0, 120)}`); await foto(`comeco-${marca}-4`);
    t = await abrir("/"); await foto(`comeco-${marca}-inicio`);
    anotar(marca ? /Combinado: amanhã às 9h/.test(t) : t.length > 60, `new account: Início${marca ? " shows the deal" : " opens"}${erros.length ? ` ERROR ${erros[0]}` : ""} | ${t.replace(/\s+/g, " ").slice(0, 200)}`);
    anotar(!PROIBIDO.test(t) && !/ME CHAMA|Missão do dia/i.test(t), "new account: nothing of the browser notices or of the previous journey");
    for (const r of ["/ranking", "/planos", "/daily-goals"]) { t = await abrir(r); anotar(!PROIBIDO.test(t) && !erros.length && t.length > 10, `new account ${r} ${erros[0] ?? ""}`); }
  })),
  ...["ligada", "desligada"].map((chave) => () => conta(`conta nova que parou no meio, chave ${chave}`, async ({ pg, abrir, foto }) => {
    await abrir("/"); await pg.waitForTimeout(1200); const t = await pg.evaluate(() => document.body.innerText); await foto(`parou-${chave}`);
    anotar(pg.url().endsWith("/onboarding-novo") && /Meta do mês/i.test(t), "stopped in the middle: opening the app goes back to the plan, the step where it stopped");
    anotar(/de R\$\s?15/.test(t), "stopped in the middle: the price already saved comes filled");
    await pg.getByRole("button", { name: "Pular" }).click({ timeout: 5000 }); await pg.waitForTimeout(500);
    await abrir("/"); await pg.waitForTimeout(1200);
    anotar(!pg.url().includes("onboarding"), "stopped in the middle: after 'Pular' it never goes back to the start");
  })),
  () => conta("teste novo acabou, nunca vendeu", async ({ pg, abrir, foto, chamadas }) => {
    await abrir("/"); await pg.waitForTimeout(800); const t = await pg.evaluate(() => document.body.innerText); await foto("dia-extra");
    anotar(/ainda não vendeu com a VANT/.test(t) && /QUERO MEU DIA GRÁTIS/.test(t), "never sold: one extra free day is offered before the plans");
    await pg.locator('[aria-label="Seu teste acabou"] button', { hasText: /^ver os planos$/ }).click({ timeout: 5000 }); await pg.waitForTimeout(900);
    anotar(PAREDE.test(await pg.evaluate(() => document.body.innerText)), "never sold: 'ver os planos' opens Apple's plans");
    await abrir("/"); await pg.locator('[aria-label="Seu teste acabou"] button', { hasText: "QUERO MEU DIA" }).click({ timeout: 5000 }); await pg.waitForTimeout(500);
    anotar(chamadas.includes("rpc/comeco_dia_extra"), "never sold: the button asks the server for the extra day");
  }),
  () => conta("teste novo acabou, vendeu", async ({ pg, abrir, foto }) => {
    await abrir("/"); await pg.waitForTimeout(800); let t = await pg.evaluate(() => document.body.innerText); await foto("vendas-guardadas");
    anotar(/Suas vendas estão guardadas/.test(t) && /R\$\s?480/.test(t), "sold: what is kept is shown first");
    await pg.locator('[aria-label="Seu teste acabou"] button', { hasText: "VER OS PLANOS" }).click({ timeout: 5000 }); await pg.waitForTimeout(900); t = await pg.evaluate(() => document.body.innerText);
    anotar(PAREDE.test(t) && /R\$ (29,90|49,90|419,90)/.test(t), "sold: then Apple's plans, with Apple's prices");
  }),
  () => conta("a hora acabou com o app fechado", async ({ pg, abrir, foto, erros }) => {
    const ler = async (ms) => { await pg.waitForTimeout(ms); return (await pg.evaluate(() => document.body.innerText)).replace(/\s+/g, " "); };
    await abrir("/defcon"); await pg.getByRole("button", { name: "Entendi" }).click({ timeout: 5000 }).catch(() => undefined); // the first-time card
    await pg.evaluate(() => scrollTo(0, 0)); let t = await ler(2500); await foto("hora-1-relatorio");
    anotar(/Relatório do Bloco #1/i.test(t) && /R\$\s?372,00/.test(t) && !/Beba água/.test(t) && !erros.length, `hour over with the app closed: the report opens and stays ${erros[0] ?? ""} | ${t.slice(0, 200)}`);
    await pg.getByRole("button", { name: /PRÓXIMO BLOCO/ }).click({ timeout: 5000 }); t = await ler(1500); await foto("hora-2-pausa");
    anotar(/Beba água/.test(t) && /0?4\s?:?\s?5\d/.test(t), `the break starts only after the report | ${t.slice(0, 120)}`);
    await abrir("/defcon"); t = await ler(1500);
    anotar(/Beba água/.test(t) && !/Relatório do Bloco/i.test(t), `opened again during the break: the same break | ${t.slice(0, 120)}`);
  }),
  () => conta("telas de permissão: ia", async ({ pg, abrir, foto }) => {
    await abrir("/my-account"); await pg.waitForTimeout(1500); await foto("perm-1-ia");
    await pg.setViewportSize({ width: 375, height: 667 }); await pg.waitForTimeout(300); await foto("perm-5-pequeno"); await pg.setViewportSize({ width: 390, height: 844 });
    await pg.getByRole("button", { name: /Ver tudo o que é enviado/ }).click({ timeout: 4000 }); await pg.waitForTimeout(400); await foto("perm-2-lista");
    await pg.getByRole("button", { name: "Agora não" }).click({ timeout: 4000 });
    for (const r of ["termos", "privacidade"]) { await abrir(`/${r}`); await pg.waitForTimeout(600); await foto(`perm-4-${r}`); }
  }),
  // the home: no window sits on top of the AI permission (the daily mission did, 01/01/2027); it opens after the answer
  ...[["ia", /Planejamento/i, "planning"], ["ia, com planejamento", /MISS[ÃA]O|meta de hoje|come[çc]ar/i, "daily mission"]].map(([qual, depois, nome], n) => () => conta(`telas de permissão: ${qual}`, async ({ pg, abrir, foto }) => {
    await abrir("/"); await pg.waitForTimeout(4000); await foto(`perm-${6 + n * 2}-inicio`);
    const janelas = () => pg.locator('[role="dialog"]').evaluateAll((x) => x.map((e) => e.innerText.replace(/\s+/g, " ").slice(0, 60)));
    const antes = await janelas();
    anotar(antes.length === 1 && /Posso usar IA/.test(antes[0]), `home, before the ${nome}: only the AI permission is open | ${antes.join(" + ")}`);
    await pg.getByRole("button", { name: "Agora não" }).click({ timeout: 4000 }); await pg.waitForTimeout(2500); await foto(`perm-${7 + n * 2}-depois`);
    const d = await janelas();
    anotar(d.length === 1 && depois.test(d[0]) && !/Posso usar IA/.test(d[0]), `home, after the answer: the ${nome} opens | ${d.join(" + ")}`);
  })),
  () => conta("telas de permissão: termos", async ({ pg, abrir, foto }) => {
    await abrir("/"); await pg.waitForTimeout(1500); await foto("perm-3-aceite");
  }),
  () => conta("teste acabou, sem plano", async ({ pg, abrir, foto }) => {
    const t = await abrir("/"); await pg.waitForTimeout(800); const t2 = await pg.evaluate(() => document.body.innerText); await foto("sem-plano");
    anotar(PAREDE.test(t + t2), "no plan: Apple's plans screen is in front");
    anotar(/R\$ (29,90|49,90|419,90)/.test(t2) && !PROIBIDO.test(t2), `no plan: the prices come from the App Store | ${t2.replace(/\s+/g, " ").slice(0, 260)}`);
    anotar(/Restaurar/i.test(t2), "no plan: there is a way to restore a purchase");
    // CSS, not role: another window under this one hides it from the accessibility tree. Real taps: they fail if something is on top
    const tela = pg.locator('[role="dialog"][aria-label="Planos da VANT"]'), rotulos = await tela.locator("button").allInnerTexts();
    console.log(`     buttons: ${rotulos.map((x) => x.replace(/\s+/g, " ")).join(" / ")}`);
    console.log(`     windows open: ${(await pg.locator('[role="dialog"]').evaluateAll((x) => x.map((e) => e.getAttribute("aria-label") ?? e.innerText.slice(0, 40)))).join(" + ")}`);
    await tela.locator("button", { hasText: "Pro anual" }).first().click({ timeout: 5000 });
    await tela.locator("button", { hasText: /^\s*Assinar/ }).last().click({ timeout: 5000 }); await pg.waitForTimeout(400);
    anotar((await pg.evaluate(() => window.__loja)).includes("VantStorekit.comprar"), "no plan: the button opens Apple's purchase sheet");
    const c = await abrir("/planos"); anotar(/R\$ (29,90|49,90|419,90)/.test(c + await pg.evaluate(() => document.body.innerText)), "no plan: /planos shows Apple's plans");
  }),
]) await rodar();
await navegador.close(); casa.close();
console.log(falhas.length ? `\n${falhas.length} FAILURE(S)` : "\nall good");
process.exit(falhas.length ? 1 : 0);
