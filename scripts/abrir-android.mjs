/* Uses the REAL Android app (installed in an emulator) with a made-up server: no real account, nothing written
 * anywhere. usage: node scripts/abrir-android.mjs <apk> <folder for pictures>   (needs adb and one device) */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { _android } from "playwright-core";

const [, , APK, FOTOS = "fotos"] = process.argv, PKG = "app.vant.vendas", APP = "https://localhost";
mkdirSync(FOTOS, { recursive: true });
const adb = (...a) => execFileSync("adb", a, { maxBuffer: 1 << 26 }), sh = (...a) => adb("shell", ...a).toString();
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const falhas = [], anotar = (ok, t) => { console.log(`${ok ? "ok  " : "FAIL"} ${t}`); if (!ok) falhas.push(t); };
const dia = (n) => new Date(Date.now() + n * 864e5).toISOString();
const hojeBR = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const UID = "11111111-1111-4111-8111-111111111111";
const LOJA = /hotmart|R\$\s?(29,90|34,90|49,90|418,80|12,90)/i; // no price and no checkout name inside the store app
const ROTAS = [...new Set([...readFileSync("src/app/router.tsx", "utf8").matchAll(/path="(\/[^"*:]*)"/g)].map((m) => m[1]))]
  .filter((r) => !process.env.RAPIDO || r === "/ranking").filter((r) => !["/auth", "/entrar", "/reset-password", "/force-password-change", "/mp/retorno", "/pb/retorno", "/onboarding-novo", "/forgot-password", "/assinar", "/bilhete"].includes(r));

const inicio = (min) => new Date(Date.now() - min * 60e3).toISOString();
const defcon = (min) => ({
  daily_goal_plans: [{ id: "plano", user_id: UID, date: hojeBR(0), daily_goal: 900 }],
  challenge_sessions: [{ id: "sessao", user_id: UID, date: hojeBR(0), status: "active", current_block_index: 0, total_blocks: 3, daily_goal: 900, total_sold: 372, started_at: inicio(min), ended_at: null, totais_servidor: false }],
  hourly_goal_blocks: [0, 1, 2].map((i) => ({ id: `bloco${i}`, plan_id: "plano", user_id: UID, hour_index: i, hour_label: `${11 + i}h`, target_amount: 300, achieved_amount: i ? 0 : 372, is_completed: false, valor_dinheiro: i ? 0 : 140, valor_cartao: 0, valor_pix: i ? 0 : 232, valor_calote: 0, valor_gorjeta: 0, timer_status: i ? "idle" : "running", timer_started_at: i ? null : inicio(min) })),
  challenge_blocks: [{ session_id: "sessao", block_index: 0, approaches_count: 41, sales_count: 17 }],
});
const ativa = { perfil: { plan_status: "active", monthly_goal: 4200, goal_hours: 8, weekly_work_days: 5 }, sub: { provider: "hotmart", status: "active", grace_until: dia(20), hotmart_subscription_id: "x" }, pro: true };
const nova = { novo: true, perfil: { plan_status: "trial", is_trial_active: true, trial_start: hojeBR(0), trial_end: hojeBR(3), created_at: dia(0), onboarding_completed: false, onboarding_step: 0 }, sub: null, pro: false };
const versao = (arq, nome) => new RegExp(`${nome} = "([\\d-]+)"`).exec(readFileSync(arq, "utf8"))[1];
const TERMOS = versao("src/shared/lib/termos.ts", "TERMOS_VERSAO"), TEXTO_IA = versao("src/shared/lib/consentimento-ia.ts", "VERSAO_DIVULGACAO_IA");
const CONTAS = {
  semConta: { semSessao: true, perfil: {}, sub: null, pro: false },
  assinante: ativa,
  comBanco: { ...ativa, banco: true },
  semResposta: { ...ativa, ia: [] },
  textoAntigo: { ...ativa, ia: [{ permitido: true, versao: "2026-11-28", texto_lido: null }] },
  semTermos: { ...ativa, ia: [], perfil: { ...ativa.perfil, termos_aceitos_versao: null, termos_aceitos_em: null } },
  nova,
  horaAcabou: { ...ativa, defcon: defcon(60.15) },
  segundoDia: { ...nova, perfil: { ...nova.perfil, onboarding_completed: true, onboarding_step: 99 }, defcon: defcon(20), resumo: { dias_vendidos: 2, vendido: 800, vendido_hoje: 372, vendas: 40, no_pix: 25, abordagens_hoje: 41, lugar: 80, horas: [{ hora: 10, total: 300 }, { hora: 11, total: 500 }] } },
  testeAcabou: { perfil: { plan_status: "expired", is_trial_active: false, trial_end: hojeBR(-1), created_at: dia(-5) }, sub: null, pro: false },
  planoVenceu: { perfil: { plan_status: "expired", is_trial_active: false, trial_end: hojeBR(-60), created_at: dia(-90) }, sub: { provider: "hotmart", status: "expired", grace_until: dia(-9), hotmart_subscription_id: "x" }, pro: false },
};

let cofre = null;
const agora = () => new Date().toISOString(), mesAtual = () => `${hojeBR(0).slice(0, 7)}-01`;
const BANCOS = [{ id: "azul", nome: "Banco Azul", papel: "trabalho", saldo: 2310 }, { id: "verde", nome: "Banco Verde", papel: "pessoal", saldo: 1500 }];
const conta = (id, name, amount, saved_amount, n) => ({ id, user_id: UID, name, amount, saved_amount, due_date: hojeBR(n), paid: false, recurring: true, payment_code: null, file_path: null, is_credit_card: false, installments: null, risco: "medio", paid_cycle: null, duration_months: null, cycles_paid: 0, plano_quitacao_dias: null, plano_quitacao_ate: null, pago_pelo_banco: null, created_at: agora() });
const lerCofre = () => cofre && { falta_vista: 0, saldo_visto: 1500, marcas: [], ...cofre, banco: BANCOS.find((b) => b.id === cofre.conexao)?.nome ?? null, status: "UPDATED", ativo: cofre.tipo !== "nenhum", recebe_venda: false, saldo: BANCOS.find((b) => b.id === cofre.conexao)?.saldo ?? null, lido_em: agora() };
const COM_BANCO = {
  planned_bills: () => [conta("luz", "Luz", 180, 180, 9), conta("aluguel", "Aluguel", 1400, 900, 14)],
  financial_goals: () => [{ id: "moto", user_id: UID, name: "Entrada da moto", target_amount: 2000, current_amount: 300, deadline: hojeBR(90), status: "active", icon: "🎯", percentual_distribuicao: 0, prazo: "medio", created_at: agora() }],
  bank_connections: () => BANCOS.map((b) => ({ id: b.id, user_id: UID, item_id: b.id, institution_name: b.nome, institution_logo: null, status: "UPDATED", last_synced_at: agora(), created_at: agora(), papel: b.papel })),
  "rpc/orbis_pro_status": () => [{ pro: true, origem: "pro", ate: dia(20), bancos: 2, verificado: true }],
  "rpc/open_finance_contas": () => BANCOS.map((b) => ({ id: b.id, banco: b.nome, logo: null, papel: b.papel, saldo: b.saldo, sugestao: null, motivo: null, entradas_30d: 0, pode_trocar: true, troca_liberada_em: null, conta_venda: b.papel === "trabalho", papel_auto: false })),
  "rpc/open_finance_caixinhas": () => [],
  "rpc/financas_home": () => ({ tem_banco: true, tem_saldo: true, saldo: 3810, bancos: BANCOS.map((x) => ({ banco: x.nome, saldo: x.saldo })), atualizado: agora(), fixas_mes: 2560, folego_dias: 30, entrou: 4180, saiu: 3460, sobrou: 720, alerta: null, causas: null, piloto: { lancamentos: 96, conferir: 0 }, precisa_papel: false, saldo_trabalho: 2310, saldo_pessoal: 1500, contas: BANCOS.map((x) => ({ id: x.id, banco: x.nome, papel: x.papel, saldo: x.saldo })) }),
  "rpc/extrato_meses": () => [{ mes: mesAtual() }],
  "rpc/extrato_resumo": () => ({ mes: mesAtual(), saiu: 3460, entrou: 4180, lancamentos: 96, bancos: ["Banco Azul", "Banco Verde"], corre: 2400, pessoal: 1060, nao_identificados: 0, perguntas: 0, entre_contas: { saiu: 0, entrou: 0, qtd: 0, pares: 0 }, contas: [{ banco: "Banco Azul", uso: "vendas", saiu: 3310, entrou: 3540, qtd: 80 }, { banco: "Banco Verde", uso: "pessoal", saiu: 150, entrou: 640, qtd: 16 }], categorias: [{ categoria: "mercadoria", rotulo: "Mercadoria", esfera: "corre", total: 2400, qtd: 40, pct: 69, anterior: 2300 }] }),
  "rpc/financas_rastreador": () => ({ tem_dados: false, mes: mesAtual(), corrente: true, dia: 1, dias_mes: 31 }),
  "rpc/analise_revisar": () => ({ pendentes: [], total_pendentes: 0, organizados: 96, perguntas: 0 }),
  "rpc/financas_cofre": () => lerCofre(),
  "rpc/financas_cofre_escolher": (p) => { cofre = { tipo: p.p_tipo, conexao: p.p_conexao }; return lerCofre(); },
  "rpc/financas_cofre_ciente": () => lerCofre(), "rpc/financas_cofre_marcar": () => lerCofre(),
};
let c = CONTAS.semConta, combinado = null, chamadas = [], repetido = null, iaDita = null, respostas = [];
const erros = [];
const perfilDe = () => ({ user_id: UID, nickname: "Teste", email: "teste@exemplo.com", phone: "11900000000", city: "Cotia", state: "SP", is_demo: false, billing_exempt: false, is_trial_active: false, trial_end: null, created_at: dia(-300), onboarding_completed: true, onboarding_step: 99,
  termos_aceitos_em: dia(-1), termos_aceitos_versao: TERMOS, email_confirmado_em: dia(-300), avatar_url: null, ranking_oculto: false, show_instagram: false, show_whatsapp: false, show_city: true, must_change_password: false, ...c.perfil });
const estado = () => ({ pode_marcar: !combinado, novo: true, hoje: hojeBR(0), cadastro: hojeBR(0), fim: hojeBR(3), chave: "BExemplo", combinado });
const usuario = () => ({ id: UID, aud: "authenticated", role: "authenticated", email: "teste@exemplo.com", email_confirmed_at: dia(-300), created_at: perfilDe().created_at, user_metadata: {}, app_metadata: {} });
const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*", "content-range": "0-0/0" };
async function servidor(r) {
  const q = r.request(), u = new URL(q.url());
  if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cab });
  const nome = u.pathname.replace("/rest/v1/", "").replace("/functions/v1/", "fn:"); chamadas.push(nome);
  let v = u.pathname.includes("/rpc/") ? null : [];
  if (u.pathname.startsWith("/auth/")) v = usuario();
  else if (nome.startsWith("fn:")) v = {};
  else if (c.banco && COM_BANCO[nome]) v = COM_BANCO[nome](q.method() === "POST" ? q.postDataJSON() : {});
  else if (nome === "profiles") v = [perfilDe()];
  else if (nome === "consentimento_ia") v = iaDita ?? c.ia ?? [{ permitido: true, versao: "2026-11-28", texto_lido: TEXTO_IA }];
  else if (nome === "rpc/responder_consentimento_ia") { const p = q.postDataJSON(); respostas.push(p); iaDita = [{ permitido: p.p_permitido, versao: "2026-11-28", texto_lido: p.p_versao }]; }
  else if (nome === "subscriptions") v = c.sub ? [c.sub] : [];
  else if (nome === "rpc/orbis_pro_status") v = [{ pro: c.pro, origem: c.pro ? "hotmart" : null, ate: dia(20), bancos: 0, verificado: false }];
  else if (nome === "rpc/vant_acesso") v = { plano: c.pro ? "pro" : "sem_plano", recursos_pro: c.pro, mentor_limite: 50, mentor_hoje: 0 };
  else if (nome === "rpc/is_orbis_admin") v = false;
  else if (nome === "rpc/check_signup_available") v = repetido;
  else if (nome === "rpc/cla_estado") v = { pode_criar: false, cla: null, aviso: null, convites: [] };
  else if (c.defcon?.[nome] && q.method() === "GET") { const d = u.searchParams.get("date"); v = d?.startsWith("eq.") && d !== `eq.${hojeBR(0)}` ? [] : c.defcon[nome]; }
  else if (nome === "rpc/comeco_marcar" || nome === "rpc/comeco_agora") { const p = q.postDataJSON(); combinado = { dia: p.p_dia ?? hojeBR(0), hora: p.p_hora, tem_aviso: false }; v = estado(); }
  else if (nome === "rpc/comeco_estado" && c.novo) v = estado();
  else if (nome === "rpc/comeco_resumo" && c.novo) v = { hoje: hojeBR(0), fim: c.perfil.trial_end, assinante: false, dias_vendidos: 0, vendido: 0, vendido_hoje: 0, gasto: 0, gasto_hoje: 0, vendas: 0, no_pix: 0, abordagens_hoje: 0, lugar: null, horas: [], pode_dia_extra: false, ...c.resumo };
  if ((q.headers().accept ?? "").includes("pgrst.object") && Array.isArray(v)) {
    if (!v.length) return r.fulfill({ status: 406, headers: cab, contentType: "application/json", body: JSON.stringify({ code: "PGRST116", details: "The result contains 0 rows", message: "no rows" }) });
    v = v[0];
  }
  return r.fulfill({ status: 200, headers: cab, contentType: "application/json", body: JSON.stringify(v) });
}

sh("settings", "put", "global", "hide_error_dialogs", "1"); adb("install", "-r", "-g", APK);
sh("am", "start", "-W", "-n", `${PKG}/.MainActivity`);
const [aparelho] = await _android.devices();
aparelho.setDefaultTimeout(60_000);
const pg = await (await aparelho.webView({ pkg: PKG })).page();
pg.setDefaultTimeout(10_000);
pg.on("pageerror", (e) => erros.push(String(e).slice(0, 300)));
const avisos = new Set();
pg.on("console", (m) => { if (m.type() !== "error" || /Failed to load resource|websocket|net::ERR/i.test(m.text())) return; const t = m.text().replace(/\s+/g, " ").slice(0, 300); if (/App render failure/.test(t)) erros.push(t); else avisos.add(t.slice(0, 160)); });
await pg.route((u) => u.host === "exemplo.supabase.co", servidor);
await pg.addInitScript(() => {
  window.__som = { lidos: 0, falhas: 0, tocou: 0 };
  const d = BaseAudioContext.prototype.decodeAudioData, s = AudioBufferSourceNode.prototype.start;
  BaseAudioContext.prototype.decodeAudioData = function (b, ok, no) { const p = d.call(this, b, ok, no); p?.then(() => { window.__som.lidos++; }, () => { window.__som.falhas++; }); return p; };
  AudioBufferSourceNode.prototype.start = function (...a) { if ((this.buffer?.duration ?? 0) > 0.2) window.__som.tocou++; return s.apply(this, a); };
});

const texto = async () => (await pg.evaluate(() => document.body.innerText)).trim();
const curto = (t, n = 150) => t.replace(/\s+/g, " ").slice(0, n);
async function foto(n) { const png = adb("exec-out", "screencap", "-p"); writeFileSync(join(FOTOS, `${n}.png`), png); await espera(50); try { execFileSync("convert", [join(FOTOS, `${n}.png`), "-resize", "360x", "-quality", "62", join(FOTOS, `${n}.jpg`)]); } catch { /* no ImageMagick: only the png */ } }
async function abrir(rota) {
  erros.length = 0;
  await pg.goto(APP + rota, { waitUntil: "domcontentloaded" });
  await pg.waitForFunction(() => (document.getElementById("root")?.innerText ?? "").trim().length > 60, null, { timeout: 7_000 }).catch(() => undefined);
  await pg.waitForTimeout(1200);
  const t = await texto(); if (/deu uma travada/.test(t) && !erros.length) erros.push("the screen broke"); return t;
}
async function entrar(nome) {
  c = CONTAS[nome]; combinado = null; chamadas = []; cofre = null; repetido = null; iaDita = null; respostas = [];
  await pg.goto(`${APP}/termos`, { waitUntil: "domcontentloaded" });
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), fim = Math.floor(Date.now() / 1000) + 86400;
  const sessao = c.semSessao ? null : { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: UID, exp: fim, role: "authenticated", aud: "authenticated" })}.x`, refresh_token: "r", token_type: "bearer", expires_in: 86400, expires_at: fim, user: usuario() };
  await pg.evaluate(async ({ sessao, uid, jaUsa }) => {
    localStorage.clear(); sessionStorage.clear();
    for (const d of (await indexedDB.databases?.()) ?? []) await new Promise((ok) => { const x = indexedDB.deleteDatabase(d.name); x.onsuccess = x.onerror = x.onblocked = ok; });
    if (sessao) localStorage.setItem("sb-exemplo-auth-token", JSON.stringify(sessao));
    localStorage.setItem("vant_boas_vindas_v1", "1"); localStorage.setItem(`orbis_tour_celebrado_${uid}`, "1"); if (jaUsa) { localStorage.setItem(`orbis_mission_completed_${uid}`, "true"); for (const t of ["dashboard", "foco", "financas"]) localStorage.setItem(`orbis_intro_vista_${uid}_${t}`, "1"); }
  }, { sessao, uid: UID, jaUsa: c.perfil.monthly_goal > 0 });
}
const tocar = (n) => pg.getByRole("button", { name: n }).first().click();
const semMissao = async () => { const b = pg.getByRole("button", { name: /^agora não$/ }); const veio = await b.waitFor({ timeout: 6000 }).then(() => true, () => false); if (veio) { await foto(`missao-${Math.round(performance.now())}`); await b.click(); await pg.waitForTimeout(700); } console.log(`     mission of the day on top: ${veio}`); return veio; };
const ler = async (ms = 1200) => { await pg.waitForTimeout(ms); return texto(); };
async function caso(nome, conta, tarefa) { if (process.env.RAPIDO && !["comBanco", "semResposta", "textoAntigo", "semTermos"].includes(conta)) return; console.log(`\n== ${nome}`); try { await entrar(conta); await tarefa(); } catch (e) { await foto(`falhou-${conta}`); anotar(false, `${nome}: ${curto(e.message, 500)} | on screen: ${curto(await texto().catch(() => "?"), 300)}`); } }

console.log(await pg.evaluate(() => navigator.userAgent));
anotar(await pg.evaluate(() => window.Capacitor?.getPlatform?.()) === "android", "the app knows it is the Android one");

await caso("cadastro", "semConta", async () => {
  let t = await abrir("/auth"); await foto("01-entrar");
  anotar(/Bem-vindo de volta/.test(t) && !LOJA.test(t), `sign-in opens | ${curto(t)}`);
  await pg.getByText("Cadastre-se").click(); await pg.waitForTimeout(400);
  await pg.fill("#name", "Teste Teste"); await pg.fill("#cpf", "52998224725"); await pg.fill("#password", "senha-de-teste"); await pg.fill("#phone", "11973460258");
  await pg.getByLabel("Estado (UF)").selectOption("SP");
  await pg.waitForFunction(() => document.querySelector('[aria-label="Cidade"]')?.options.length > 1, null, { timeout: 15_000 });
  await pg.getByLabel("Cidade").selectOption({ index: 5 });
  repetido = "phone"; await tocar(/Começar meus 3 dias/); t = await ler(1500); await foto("02-telefone-repetido");
  anotar(/Já existe uma conta com esse telefone/.test(t) && !chamadas.some((x) => x.includes("v1/signup")), "phone that already has an account: says so at once and creates nothing");
});

await caso("quem assina: todas as telas", "assinante", async () => {
  let t = await abrir("/"); await pg.waitForTimeout(1500); await foto("03-inicio");
  anotar(t.length > 80 && !/VER PLANOS E ASSINAR|RENOVAR ASSINATURA/.test(t), `home opens, no plans wall | ${curto(t)}`);
  anotar(/Competição/.test(t), "home: the Competition row is there");
  for (const r of ROTAS) {
    t = await abrir(r); const achou = ["/termos", "/privacidade", "/suporte", "/excluir-conta"].includes(r) ? null : LOJA.exec(t);
    anotar(!achou && !erros.length && t.length > 10, `${r} ${t.length} letters${achou ? ` SAYS "${achou[0]}"` : ""}${erros.length ? ` ERROR ${erros[0]}` : ""} | ${curto(t, 80)}`);
    if (["/ranking", "/planos", "/my-account", "/daily-goals", "/insights"].includes(r) || erros.length) await foto(`04${r.replaceAll("/", "-")}`);
  }
  for (const r of ["/cla", "/x1", "/competitions", "/indica"]) { t = await abrir(r); await foto(`05${r.replaceAll("/", "-")}`); anotar(!LOJA.test(t) && !erros.length, `${r}${erros.length ? ` ERROR ${erros[0]}` : ""} | ${curto(t, 200)}`); }
  t = await abrir("/x1"); await pg.getByText("LIGAR MEU BANCO").first().scrollIntoViewIfNeeded(); await pg.waitForTimeout(600); t = await texto(); await foto("05-x1-trava");
  anotar(/LIGAR MEU BANCO/.test(t) && !/R\$\s?12,90/.test(t), "X1 without a bank: the lock is there, with no price");
  await abrir("/"); await pg.getByRole("button", { name: "Entendi" }).click({ timeout: 4000 }).catch(() => undefined); await semMissao(); await pg.getByRole("link", { name: /Perfil/ }).or(pg.getByRole("button", { name: /Perfil/ })).first().click(); await pg.waitForTimeout(1500);
  const antes = pg.url(); console.log(`     before back: ${antes}`); await foto("06-antes-do-voltar");
  sh("input", "keyevent", "4"); await espera(2500); await foto("06-depois-do-voltar"); console.log(`     focus: ${sh("dumpsys", "window").match(/mCurrentFocus.*/)?.[0]}`);
  anotar(sh("dumpsys", "activity", "activities").includes(`${PKG}/.MainActivity`) && pg.url() !== antes, `Android's back button goes back one screen | ${pg.url()}`);
});

await caso("cofre do Mês Blindado", "comBanco", async () => {
  let t = await abrir("/finances?aba=raiox"); for (let i = 0; i < 2; i++) { await pg.getByRole("button", { name: "Entendi" }).click({ timeout: 3000 }).catch(() => undefined); }
  await pg.getByRole("button", { name: /Escolher meu cofre/ }).first().scrollIntoViewIfNeeded(); await foto("30-cofre-convite");
  await tocar(/Escolher meu cofre/); await pg.getByRole("radio").first().waitFor(); t = await ler(900); await foto("31-cofre-escolher");
  anotar(/Qual é o seu cofre/.test(t) && await pg.getByRole("radio").count() === 2, `vault: the sheet opens with the two accounts | ${curto(t.slice(t.indexOf("Qual é o seu cofre")), 200)}`);
  await tocar(/^Usar Banco Verde/); await ler(1500); anotar(cofre?.tipo === "conta" && cofre?.conexao === "verde", `vault: the choice goes to the server | ${JSON.stringify(cofre)}`);
  await abrir("/finances?aba=planejar"); await pg.getByRole("region", { name: "Seu cofre" }).waitFor({ timeout: 15_000 }).catch(() => undefined); await pg.getByRole("region", { name: "Seu cofre" }).scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => undefined); t = await texto(); await foto("32-cofre-mes-blindado");
  anotar(await pg.getByRole("region", { name: "Seu cofre" }).count() > 0 && !LOJA.test(t) && !erros.length, `vault: the strip shows in the Mês Blindado, no price ${erros[0] ?? ""} | ${curto(t, 260)}`);
});

await caso("permissão da IA: conta que ainda não respondeu", "semResposta", async () => {
  let t = await abrir("/"); await pg.getByRole("button", { name: "Autorizar" }).waitFor(); t = await ler(700); await foto("20-ia-pedido");
  anotar(/Posso usar IA/.test(t) && /Anthropic/.test(t) && /OpenAI/.test(t) && !respostas.length, "AI permission: the new sheet, both companies named, nothing answered by itself");
  const cabe = await pg.evaluate(() => [...document.querySelectorAll("button")].filter((b) => ["Autorizar", "Agora não"].includes(b.innerText.trim())).map((b) => { const q = b.getBoundingClientRect(); return q.top > 0 && q.bottom <= innerHeight && q.width > 100; }));
  anotar(cabe.length === 2 && cabe.every(Boolean), "AI permission: the two answers are inside the screen");
  anotar(!(await semMissao()) && await pg.getByRole("button", { name: "Autorizar" }).isVisible(), "AI permission: alone on the screen, the mission of the day waits"); await foto("20b-ia-sozinha");
  await tocar(/Ver tudo o que é enviado/); t = await ler(700); await foto("21-ia-lista"); anotar(/Tudo o que é enviado/.test(t) && t.length > 800, `AI permission: the whole list opens | ${t.length} letters`);
  await tocar("Voltar"); await pg.waitForTimeout(400); await tocar("Agora não"); await ler(1200);
  anotar(respostas.length === 1 && respostas[0].p_permitido === false && respostas[0].p_versao === TEXTO_IA, `AI permission: "Agora não" saves no | ${JSON.stringify(respostas)}`);
  for (let i = 0; i < 2; i++) await pg.getByRole("button", { name: "Entendi" }).click({ timeout: 3000 }).catch(() => undefined);
  await foto("21b-depois-da-resposta"); anotar(await semMissao(), "the mission of the day opens after the answer");
  t = await abrir("/"); anotar(!/Posso usar IA/.test(t), "AI permission: does not ask again after the answer");
});

await caso("permissão da IA: quem respondeu o texto antigo", "textoAntigo", async () => {
  await abrir("/"); await pg.waitForTimeout(1500); const t = await texto();
  if (TEXTO_IA === "2026-11-28") { console.log("     the text version did not change"); return; }
  anotar(/Posso usar IA/.test(t), "AI permission: who answered the older text is asked once more");
  anotar(!(await semMissao()), "AI permission (older text): the mission of the day waits too"); await tocar("Autorizar"); await ler(1200); anotar(respostas[0]?.p_permitido === true && respostas[0]?.p_versao === TEXTO_IA, `AI permission: "Autorizar" saves yes | ${JSON.stringify(respostas)}`);
});

await caso("Termos e privacidade", "semTermos", async () => {
  await abrir("/"); await pg.getByRole("button", { name: /Li e concordo/ }).waitFor(); let t = await ler(700); await foto("22-aceite");
  anotar(/Termos de Uso/.test(t) && /opcional/.test(t) && !(await pg.locator("input[type=checkbox]").first().isChecked()), "acceptance: the AI box is separate and starts unchecked");
  for (const [nome, rota, n] of [["Termos de Uso", "/termos", "23-termos"], ["Política de Privacidade", "/privacidade", "24-privacidade"]]) {
    await pg.getByRole("link", { name: new RegExp(nome) }).first().click(); await pg.waitForTimeout(3500); t = await texto(); await foto(n);
    anotar(pg.url().endsWith(rota) && /Em poucas linhas/i.test(t), `${nome}: the tap opens it inside the app | ${pg.url()} ${curto(t, 90)}`);
    const partes = pg.locator("details"), q = await partes.count(); await partes.nth(3).locator("summary").click(); await pg.waitForTimeout(400); await foto(`${n}-aberto`);
    anotar(q > 5 && await partes.nth(3).evaluate((d) => d.open && d.innerText.length > 200), `${nome}: ${q} parts, and one opens with its text`);
    anotar(!/\bR\$\s?\d/.test(await pg.evaluate(() => document.body.textContent)), `${nome}: no price`);
    await tocar("Voltar"); await pg.getByRole("button", { name: /Li e concordo/ }).waitFor();
  }
  await tocar(/Li e concordo/); const t0 = Date.now(); for (let i = 0; i < 20 && !respostas.length; i++) await pg.waitForTimeout(500); console.log(`     answer saved after ${Date.now() - t0} ms, window closed: ${await pg.getByText("Li e concordo com os Termos").waitFor({ state: "hidden", timeout: 5000 }).then(() => true, () => false)}`); t = await ler(500); await foto("25-depois-do-aceite"); console.log(`     after: ${curto(t, 160)}`); anotar(respostas.length === 1 && respostas[0].p_permitido === false, `acceptance without the box: AI stays off | ${JSON.stringify(respostas)}`);
});

await caso("conta nova: o começo novo", "nova", async () => {
  let t = await abrir("/onboarding-novo"); await pg.waitForTimeout(1500); await foto("06-comeco-produto");
  anotar(/CONTINUAR/i.test(t) && !erros.length, `new start opens | ${curto(t)}`);
  await tocar("Mentos"); await tocar("R$ 10"); await tocar("CONTINUAR"); t = await ler(); await foto("07-comeco-meta");
  anotar(/Meta do mês/i.test(t), "new start: the new goal screen");
  await tocar("SALVAR MEU PLANO"); t = await ler(); await foto("08-comeco-quando");
  anotar(/vai vender/i.test(t) && !/te chamo/.test(t), `new start: asks when | ${curto(t)}`);
  await tocar(/^Amanhã/); t = await ler(1800); await foto("09-depois-de-amanha");
  anotar(chamadas.includes("rpc/comeco_marcar"), "new start: the day goes to the server");
  anotar(pg.url().includes("/defcon?treino=1") && !/tela inicial|PODE ME CHAMAR/i.test(t), `new start: straight to the practice run, no pinning and no notice | ${curto(t)}`);
  t = await abrir("/"); await pg.waitForTimeout(800); await foto("10-combinado");
  console.log(`     Início: ${curto(t, 300)}`);
  anotar(!LOJA.test(t) && !erros.length && !/ME CHAMA NA HORA/.test(t), "new account: Início with no price and no button of a notice that would not arrive");
  for (const r of ["/planos", "/pro", "/bank-connections", "/ranking"]) { t = await abrir(r); anotar(!LOJA.test(t) && !erros.length, `new account ${r} ${erros[0] ?? ""} | ${curto(t, 120)}`); }
});

await caso("a hora acabou com o app fechado", "horaAcabou", async () => {
  await abrir("/defcon"); await pg.getByRole("button", { name: /Entendi|Fechar/ }).first().click({ timeout: 4000 }).catch(() => undefined);
  let t = await ler(2500); await foto("11-relatorio-da-hora");
  anotar(/Relatório do Bloco #1/i.test(t) && !/Beba água/.test(t) && !erros.length, `the hour's report opens and stays | ${curto(t)}`);
  await pg.getByRole("button", { name: "Entendi" }).click({ timeout: 6000 }).catch(() => undefined);
  await pg.getByRole("button", { name: /PRÓXIMO BLOCO/ }).first().click(); t = await ler(1500); await foto("12-pausa");
  anotar(/Beba água/.test(t), `the break comes after the report | ${curto(t)}`);
});

await caso("segundo dia de venda: venda, som e fim do dia", "segundoDia", async () => {
  await abrir("/defcon"); let t = await ler(1500); await foto("13-vendendo");
  await pg.locator('[data-tour="defcon-venda"]').click(); await pg.waitForTimeout(500);
  await pg.locator('[aria-labelledby="defcon-sale-title"] input').first().fill("10"); await pg.waitForTimeout(300);
  await pg.locator('[aria-labelledby="defcon-sale-title"]').getByRole("button", { name: /^Pix/i }).first().click(); await pg.waitForTimeout(1500);
  const som = await pg.evaluate(() => window.__som); console.log(`     sound: ${JSON.stringify(som)}`);
  anotar(som.lidos >= 1 && som.falhas === 0 && som.tocou >= 1, "sale saved: the phone reads the new sound and starts it");
  await pg.locator('[data-tour="defcon-encerrar"]').click(); await pg.waitForTimeout(400); await tocar("SIM, ENCERRAR"); t = await ler(1800); await foto("14-custo-do-dia");
  anotar(/custo hoje/i.test(t) && !/VANT Pro/i.test(t) && !LOJA.test(t), `end of the day: the costs, with no Pro ad | ${curto(t)}`);
  await pg.locator("button.orbis-cta").last().click(); t = await ler(900); await foto("15-corrida"); t = await ler(2500); console.log(`     race: ${curto(t, 220)}`);
  for (let i = 0; i < 8 && !/sobrou pra você|Finalizar dia/i.test(t); i++) { await pg.locator("button.orbis-cta").last().click({ timeout: 2500 }).catch(() => undefined); t = await ler(1500); }
  await foto("16-relatorio-do-dia"); anotar(/Finalizar dia|sobrou/i.test(t) && !LOJA.test(t) && !erros.length, `the report of the day, no price ${erros[0] ?? ""} | ${curto(t, 220)}`);
  await pg.getByRole("button", { name: /Finalizar dia/i }).first().click(); t = await ler(2500); await foto("17-depois-do-dia"); console.log(`     after: ${curto(t, 260)}`);
  await pg.locator("button.orbis-cta").last().click({ timeout: 3000 }).catch(() => undefined); t = await ler(2000); await foto("18-saida");
  anotar(!LOJA.test(t) && !/ESCOLHER MEU PLANO|ASSINAR O/.test(t) && !erros.length, `2nd day: the offer with prices never shows in the store app | ${pg.url()} ${curto(t, 160)}`);
});

for (const [nome, conta, rotulo] of [["teste acabou", "testeAcabou", "VER PLANOS E ASSINAR"], ["plano venceu", "planoVenceu", "RENOVAR ASSINATURA"]]) await caso(nome, conta, async () => {
  await abrir("/"); await pg.waitForFunction((r) => document.body.innerText.includes(r), rotulo, { timeout: 9000 }).catch(() => undefined); const t = await ler(300); await foto(`19-${conta}`);
  anotar(t.includes(rotulo) && !LOJA.test(t), `"${rotulo}", no price | ${curto(t, 260)}`);
});

console.log(`\nconsole errors seen:\n${[...avisos].slice(0, 25).join("\n")}`);
const quedas = adb("logcat", "-d").toString().split("\n").filter((l) => /FATAL EXCEPTION/.test(l)).length;
anotar(quedas === 0, `the app did not crash (${quedas})`);
await aparelho.close();
console.log(falhas.length ? `\n${falhas.length} FAILURE(S)\n${falhas.join("\n")}` : "\nall good");
process.exit(falhas.length ? 1 : 0);
