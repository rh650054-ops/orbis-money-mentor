// Vant — hotmart-ler (Rick, 01/12/2026, P0 "cliente pagante sem acesso"). READ-ONLY look at Hotmart for a
// short list of subscription codes: the subscription as Hotmart sees it today (status, next charge, plan,
// price, subscriber e-mail) and every purchase of it (approved date, status, value, method, cycle number).
// Only GET requests to Hotmart (plus the OAuth token request). Writes nothing anywhere, logs no personal
// data and never returns or logs the credentials or the token.
// Door: x-orbis-cron header (painel_tokens nome='cron'), compared in constant time. Called from inside the
// database (pg_net) so the door token never leaves the server. Body: { codigos: string[] } (max 40).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TOKEN_URL = "https://api-sec-vlc.hotmart.com/security/oauth/token";
const API = "https://developers.hotmart.com/payments/api/v1/subscriptions";

function mesmo(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function token(): Promise<string | null> {
  const id = Deno.env.get("HOTMART_CLIENT_ID"), segredo = Deno.env.get("HOTMART_CLIENT_SECRET"), basic = Deno.env.get("HOTMART_BASIC");
  if (!id || !segredo || !basic) return null;
  const qs = new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: segredo });
  const r = await fetch(`${TOKEN_URL}?${qs}`, { method: "POST", headers: { Authorization: basic.startsWith("Basic ") ? basic : `Basic ${basic}` } });
  if (!r.ok) return null;
  return ((await r.json()) as { access_token?: string }).access_token ?? null;
}

type Item = { subscriber_code?: string; status?: string; date_next_charge?: number; accession_date?: number; request_date?: number;
  plan?: { name?: string; recurrency_period?: number }; price?: { value?: number }; subscriber?: { email?: string } };
type Compra = { transaction?: string; approved_date?: number; order_date?: number; status?: string; recurrency_number?: number;
  price?: { value?: number }; payment_type?: string; payment_method?: string };

const dia = (ms?: number) => (ms ? new Date(ms).toISOString() : null);

Deno.serve(async (req) => {
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const { data: tk } = await admin.from("painel_tokens").select("token").eq("nome", "cron").maybeSingle();
    if (!mesmo(req.headers.get("x-orbis-cron") ?? "", String((tk as { token?: string } | null)?.token ?? ""))) return json({ error: "nao_autorizado" }, 401);
    const corpo = await req.json().catch(() => ({})) as { codigos?: unknown };
    const codigos = [...new Set((Array.isArray(corpo.codigos) ? corpo.codigos : []).map(String).filter((c) => /^[A-Z0-9]{6,12}$/i.test(c)))].slice(0, 40);
    if (codigos.length === 0) return json({ error: "sem_codigos" }, 400);
    const t = await token();
    if (!t) return json({ error: "sem_credenciais" }, 500);
    const h = { Authorization: `Bearer ${t}` };

    const saida = [];
    for (const c of codigos) {
      const r1 = await fetch(`${API}?${new URLSearchParams({ subscriber_code: c })}`, { headers: h, signal: AbortSignal.timeout(15000) });
      const it = r1.ok ? (((await r1.json()) as { items?: Item[] }).items ?? []).find((i) => i.subscriber_code === c) : undefined;
      const r2 = await fetch(`${API}/${encodeURIComponent(c)}/purchases`, { headers: h, signal: AbortSignal.timeout(15000) });
      const cs = r2.ok ? ((await r2.json()) as Compra[] | { items?: Compra[] }) : [];
      const lista = Array.isArray(cs) ? cs : (cs.items ?? []);
      saida.push({
        codigo: c, http: [r1.status, r2.status],
        status: it?.status ?? null, proxima_cobranca: dia(it?.date_next_charge), adesao: dia(it?.accession_date),
        plano: it?.plan?.name ?? null, periodo_dias: it?.plan?.recurrency_period ?? null, preco: it?.price?.value ?? null,
        email: it?.subscriber?.email ?? null,
        compras: lista.map((p) => ({ transacao: p.transaction ?? null, status: p.status ?? null, aprovada: dia(p.approved_date), pedido: dia(p.order_date),
          ciclo: p.recurrency_number ?? null, valor: p.price?.value ?? null, tipo: p.payment_type ?? null, metodo: p.payment_method ?? null })),
      });
    }
    console.log("hotmart-ler", codigos.length, "assinaturas");
    return json({ lidas: saida.length, assinaturas: saida });
  } catch (e) {
    console.error("hotmart-ler", e instanceof Error ? e.message : "erro");
    return json({ error: "erro_interno" }, 500);
  }
});
