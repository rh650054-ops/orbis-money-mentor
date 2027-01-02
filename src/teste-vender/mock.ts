/* DEMO BRANCH ONLY, never merged. Invented people, banks and amounts; nothing here reaches the real server.
   ?e=banco (default) | sobra | caiu | fechado | sem | essencial | pro | vazio */
export const estado = new URLSearchParams(location.search).get("e") ?? "banco";
const EU = "00000000-0000-4000-8000-000000000001";
const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const dia = (n: number) => { const d = new Date(`${hoje}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const min = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const temBanco = ["banco", "sobra", "caiu", "fechado"].includes(estado);
const ehPro = temBanco || estado === "pro";
type D = [lancado: number, caiu: number, dinheiro: number, semForma: number, pix: number, maq: number];
const HOJE: Record<string, D> = { banco: [480, 260, 90, 90, 11, 2], sobra: [250, 110, 220, 0, 5, 0], caiu: [480, 0, 140, 0, 0, 0], fechado: [0, 0, 0, 0, 0, 0], sem: [480, 0, 140, 0, 0, 0], essencial: [480, 0, 140, 0, 0, 0], pro: [480, 0, 140, 0, 0, 0], vazio: [0, 0, 0, 0, 0, 0] };
const ANTES: D[] = [[520, 400, 120, 0, 14, 3], [310, 190, 80, 0, 8, 0], [0, 0, 0, 0, 0, 0], [450, 380, 90, 0, 13, 1], [610, 455, 155, 0, 17, 4], [290, 240, 50, 0, 9, 0]];
const dias = [HOJE[estado]!, ...(estado === "vazio" ? [] : ANTES)].map(([lancado, caiu, dinheiro, sem_forma, pix, maq], i) => ({
  dia: dia(i), fez: lancado, lancado, dinheiro, caiu: temBanco ? caiu : null, sem_forma, depois: 0, pessoal: 0, qtd: pix + maq, maq_qtd: maq, maq: maq * 20, conferido: i > 0,
}));
const conciliacao = { hoje, tem_banco: temBanco, ultima_leitura: temBanco ? min(estado === "caiu" ? 2600 : 12) : null, dias,
  ultimas: !temBanco || estado === "caiu" ? [] : [0, 1].flatMap((n) => [
    { dia: dia(n), quando: min(20 + n * 1440), valor: 20, maq: false, nome: "Bia" }, { dia: dia(n), quando: min(33 + n * 1440), valor: 35, maq: false, nome: "Lucas" }, { dia: dia(n), quando: min(52 + n * 1440), valor: 40, maq: true, nome: null }]) };
const bancos = !temBanco ? [] : [
  { id: "b1", item_id: "i1", institution_name: "Banco Um", institution_logo: null, status: estado === "caiu" ? "WAITING_USER_INPUT" : "UPDATED", last_synced_at: min(estado === "caiu" ? 2600 : 12), created_at: min(90000), papel: "trabalho" },
  { id: "b2", item_id: "i2", institution_name: "Banco Dois", institution_logo: null, status: "UPDATED", last_synced_at: min(12), created_at: min(80000), papel: "pessoal" }];
const perfil = { user_id: EU, nickname: "Léo Alves", is_demo: false, billing_exempt: false, subscription_id: null, plan_status: estado === "essencial" ? "active" : "trial",
  is_trial_active: estado !== "essencial" && !ehPro, trial_end: dia(-2) };
const json = (d: unknown) => Promise.resolve(new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } }));
const real = window.fetch.bind(window);
window.fetch = ((entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  if (!url.includes("supabase.co")) return real(entrada, init);
  const um = new Headers(init?.headers ?? (entrada instanceof Request ? entrada.headers : undefined)).get("accept")?.includes("vnd.pgrst.object");
  if (url.includes("/rpc/vender_conciliacao")) return json(conciliacao);
  if (url.includes("/rpc/orbis_pro_status")) return json([{ pro: ehPro, origem: ehPro ? "hotmart" : null, ate: null, bancos: ehPro ? 2 : 0, verificado: temBanco }]);
  if (url.includes("/rpc/open_finance_contas")) return json(bancos.map((b) => ({ id: b.id, banco: b.institution_name, logo: null, papel: b.papel, saldo: 0, sugestao: null, motivo: null, entradas_30d: 0, pode_trocar: true, troca_liberada_em: null, conta_venda: true })));
  if (url.includes("/bank_connections")) return json(bancos);
  if (url.includes("/rest/v1/profiles")) return json(um ? perfil : [perfil]);
  return json(url.includes("/rpc/") ? null : []);
}) as typeof fetch;
window.open = (() => ({ opener: null })) as unknown as typeof window.open; // the demo opens no checkout
const ref = new URL(import.meta.env.VITE_SUPABASE_URL as string).hostname.split(".")[0];
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const exp = Math.floor(Date.now() / 1000) + 86400 * 30;
const user = { id: EU, aud: "authenticated", role: "authenticated", email: "teste@exemplo.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify({ access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: EU, exp })}.x`, refresh_token: "x", token_type: "bearer", expires_in: 86400 * 30, expires_at: exp, user }));
