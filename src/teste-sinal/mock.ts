/* DEMO BRANCH ONLY, never merged. Invented data; nothing here reaches the real server. */
const q = new URLSearchParams(location.search);
const estado = q.get("e") ?? "resultado";
const R = Math.random; void R;
const C = { lat: -23.5614, lng: -46.6559 };
const H = (p: Record<number, number>) => Array.from({ length: 24 }, (_, i) => p[i] ?? (i >= 7 && i <= 20 ? 20 + ((i * 37) % 30) : 0));
const base = { sessoes: 0, total: null, minutos: null, rs_hora: null, horas: null, bom: 0, medio: 0, ruim: 0, duracao: null, duracao_votos: 0, score: 1 };
const s = (osm_id: number, vias: string, dx: number, dy: number, distancia_km: number, densidade: number, vendedores: number, extra: object = {}) =>
  ({ ...base, osm_id, vias, lat: C.lat + dy, lng: C.lng + dx, distancia_km, densidade, vendedores, ...extra });
const QUENTE = H({ 8: 90, 9: 70, 10: 88, 11: 160, 12: 150, 13: 120, 14: 95, 15: 80, 16: 110, 17: 190, 18: 205, 19: 120 });
const LISTA = [
  s(1, "Avenida das Flores x Rua do Sol", 0.006, 0.004, 0.8, 9, 6, { rs_hora: 74, total: 9100, minutos: 7400, horas: QUENTE, duracao: "longo", duracao_votos: 5, bom: 5, medio: 1 }),
  s(2, "Rua Boa Vista x Avenida Central", -0.005, 0.006, 1.1, 7, 4, { rs_hora: 58, total: 5200, minutos: 5400, horas: H({ 11: 90, 12: 130, 17: 120, 18: 110 }), duracao: "medio", duracao_votos: 2, bom: 3 }),
  s(3, "Avenida Brasil Novo x Rua Três", 0.009, -0.005, 1.3, 8, 2, { sessoes: 3 }),
  s(4, "Rua da Estação x Rua Nova", -0.009, -0.004, 1.2, 6, 1, { sessoes: 1, duracao: "curto", duracao_votos: 1 }),
  s(5, "Avenida do Parque x Rua Cinco", 0.002, -0.009, 1.0, 6, 0),
  s(6, "Rua Alegre x Rua das Palmeiras", -0.002, 0.011, 1.3, 5, 0),
  s(7, "Avenida Norte x Rua Sete", 0.012, 0.007, 1.6, 5, 0),
  s(8, "Rua do Mercado x Rua Oito", -0.013, 0.003, 1.5, 4, 0),
];
const json = (d: unknown, h: Record<string, string> = {}) => new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json", ...h } });
const nunca = () => new Promise<Response>(() => undefined);
const real = window.fetch.bind(window);
window.fetch = ((entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  if (!url.includes("supabase.co")) return real(entrada, init);
  const f = url.split("/rpc/")[1]?.split("?")[0];
  if (f === "vant_acesso") return Promise.resolve(json({ plano: estado === "sempro" ? "essencial" : "pro", recursos_pro: estado !== "sempro", mentor_limite: 10, mentor_hoje: 0 }));
  if (f === "caca_sinais_quentes") {
    if (estado === "buscando") return nunca();
    if (estado === "falha") return Promise.resolve(new Response(JSON.stringify({ code: "57014", message: "statement timeout" }), { status: 500, headers: { "content-type": "application/json" } }));
    return Promise.resolve(json(estado === "vazio" ? [] : estado === "semvenda" ? LISTA.slice(4) : LISTA));
  }
  if (f === "caca_cidade_centro") return Promise.resolve(json([{ ...C, total: 900 }]));
  if (f === "caca_cidades") return Promise.resolve(json(["São Paulo|SP", "Porto Alegre|RS", "Rio de Janeiro|RJ", "Cotia|SP", "Osasco|SP", "Campinas|SP"].map((x) => ({ cidade: x.split("|")[0], uf: x.split("|")[1], total: 100 }))));
  if (f === "caca_sinal_meus") return Promise.resolve(json(q.get("meu") === "0" ? [] : [{ osm_id: 2, lat: C.lat, lng: C.lng, vias: "Rua Boa Vista x Avenida Central", dias: 4, total: 1900, minutos: 1740, rs_hora: 66, melhor_dia_semana: 5, melhor_hora: 17, ultima_data: "2026-12-30" }]));
  if (f) return Promise.resolve(json(null));
  if (url.includes("/user_presence")) return Promise.resolve(new Response(null, { status: 200, headers: { "content-range": "0-2/3" } }));
  if (url.includes("/profiles")) return Promise.resolve(json([{ city: "São Paulo", state: "SP", plan_status: "active", compartilha_pontos: true }]));
  return Promise.resolve(json([]));
}) as typeof fetch;

const ref = new URL(import.meta.env.VITE_SUPABASE_URL as string).hostname.split(".")[0];
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const exp = Math.floor(Date.now() / 1000) + 86400 * 30;
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "teste@exemplo.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify({ access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, exp })}.x`, refresh_token: "x", token_type: "bearer", expires_in: 86400 * 30, expires_at: exp, user }));
localStorage.removeItem("orbis_gps_last");
Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
  getCurrentPosition: (ok: (p: unknown) => void, erro: (e: unknown) => void) => setTimeout(() => (estado === "semgps" ? erro({ code: 1 }) : ok({ coords: { latitude: C.lat, longitude: C.lng } })), 20),
} });
const clicar = (txt: string, n = 0) => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent?.trim().includes(txt)); if (b) b.click(); else if (n < 60) setTimeout(() => clicar(txt, n + 1), 100); };
if (!["inicio", "sempro", "cidades"].includes(estado)) setTimeout(() => clicar("PERTO DE MIM"), 700);
if (estado === "cidades") setTimeout(() => clicar("São Paulo · SP"), 900);
const abre = q.get("abre"); // opens a row after the answer
if (abre) { const t = setInterval(() => { const b = document.querySelector<HTMLButtonElement>(`#sinal-${abre} button`); if (b) { clearInterval(t); b.click(); } }, 200); }
