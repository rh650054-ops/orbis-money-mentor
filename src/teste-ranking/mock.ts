/* DEMO BRANCH ONLY, never merged. Invented people and amounts; nothing here reaches the real server.
   ?e=vendeu (default) | sem | cheio-sem | vazio | oculto | lider */
const q = new URLSearchParams(location.search);
export const estado = q.get("e") ?? "vendeu";
const EU = "00000000-0000-4000-8000-000000000001";
type P = [nome: string, total: number, foto: string, verificado: boolean, minutos: number];
const TOPO: P[] = [["Nina Faria", 21350, "nina", true, 300], ["Otávio Ramos", 16720, "", false, 90], ["Tito Lemos", 14110, "tito", true, 45]];
const MEIO: P[] = [["Jade Prado", 12980, "", true, 600], ["Ravi Costa", 12640, "ravi", true, 0], ["Cora Viana", 12310, "cora", false, 26], ["Ícaro Nunes", 11870, "", true, 120], ["Lia Teles", 11420, "lia", false, 31], ["Samuel Kato", 10990, "", false, 2880], ["Maitê Gomes", 10560, "maite", true, 240]];
const NOMES = ["Bela Moura", "Caio Reis", "Duna Alves", "Enzo Brito", "Flora Dias", "Guto Lins", "Hana Sato", "Ivo Matos", "Joana Pires", "Kléber Luz"];
const RESTO: P[] = Array.from({ length: 60 }, (_, i) => [NOMES[i % 10]!, Math.round(10100 - i * 165 + (i % 3) * 20), "", i % 2 === 0, 60 * (i + 1)] as P);
RESTO[11] = ["Edu", 8390, "edu", false, 180];
const DIA2: P[] = [["Nina Faria", 1180, "nina", true, 300], ["Otávio Ramos", 1090, "", false, 90], ["Tito Lemos", 440, "tito", false, 45], ["Jade Prado", 260, "", false, 5], ["Ravi Costa", 210, "ravi", true, 25], ["Samuel Kato", 120, "", false, 960], ["Lia Teles", 48, "lia", false, 0]];
const MEU: P = ["Léo Alves", estado === "lider" ? 22100 : 7960, "leo", true, 2];
const gente: P[] = estado === "vazio" ? [] : estado === "sem" || estado === "oculto" ? DIA2 : [...TOPO, ...MEIO, ...RESTO];
const linhas = (estado === "vendeu" || estado === "lider" ? [...gente, MEU] : gente).map(([nome, total, foto, verificado, min], i) => ({
  id: `l${i}`, user_id: nome === "Léo Alves" ? EU : `u${i}`, nome_usuario: nome, nickname: nome, avatar_url: foto ? `/avatares/teste${foto}.svg` : null, mes_referencia: "2027-01",
  faturamento_total_mes: total, dias_trabalhados_mes: 20, constancia_maior_streak: 5, constancia_streak_atual: 3, posicao_faturamento: null, posicao_constancia: null, verificado,
  faturamento_semana: total, last_active_at: new Date(Date.now() - min * 60_000).toISOString(),
})).sort((a, b) => b.faturamento_total_mes - a.faturamento_total_mes);
const json = (d: unknown) => Promise.resolve(new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } }));
const real = window.fetch.bind(window);
window.fetch = ((entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  if (!url.includes("supabase.co")) return real(entrada, init);
  const um = new Headers(init?.headers ?? (entrada instanceof Request ? entrada.headers : undefined)).get("accept")?.includes("vnd.pgrst.object");
  if (url.includes("/rpc/get_weekly_ranking_verified") || url.includes("/public_profiles") || url.includes("/user_presence")) return json(linhas);
  if (url.includes("/leaderboard_stats")) return json(um || url.includes("user_id=eq") ? linhas.filter((l) => l.user_id === EU) : linhas);
  if (url.includes("/profiles")) { const eu = { user_id: EU, nickname: "Léo Alves", avatar_url: "/avatares/testeleo.svg", instagram: "leo", show_instagram: true, ranking_oculto: estado === "oculto", plan_status: "active" }; return json(um ? eu : [eu]); }
  return json(url.includes("/rpc/") ? null : []);
}) as typeof fetch;
const ref = new URL(import.meta.env.VITE_SUPABASE_URL as string).hostname.split(".")[0];
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const exp = Math.floor(Date.now() / 1000) + 86400 * 30;
const user = { id: EU, aud: "authenticated", role: "authenticated", email: "teste@exemplo.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify({ access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: EU, exp })}.x`, refresh_token: "x", token_type: "bearer", expires_in: 86400 * 30, expires_at: exp, user }));
localStorage.setItem(`orbis_intro_vista_${EU}_ranking`, "1");
localStorage.setItem(`orbis_ranking_convite_${EU}`, "1");
localStorage.removeItem(`orbis_last_league_${EU}`);
