// Vant — hotmart-cancelar-duplicada (Rick, 01/12/2026, P0). Cancels ONE duplicate Hotmart subscription of a
// customer who pays two plans, after checking at Hotmart (GET) that:
//   · the subscription to cancel and the one to keep belong to the same subscriber e-mail (the given one);
//   · the one to keep is ACTIVE (the customer never loses access);
//   · the one to cancel is live (ACTIVE / DELAYED / OVERDUE) and is NOT the subscription that holds any
//     account's access row here (subscriptions.hotmart_subscription_id).
// Never refunds (refunds are decided and done separately) and sends no Hotmart e-mail (send_mail false), so
// the team's own contact reaches the customer first. { teste: true } = checks only, cancels nothing.
// Door: x-orbis-cron (painel_tokens nome='cron'), constant-time; called from inside the database (pg_net)
// so the door token never leaves the server. Credentials only from the Supabase panel; never logged.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TOKEN_URL = "https://api-sec-vlc.hotmart.com/security/oauth/token";
const API = "https://developers.hotmart.com/payments/api/v1/subscriptions";
const VIVA = ["ACTIVE", "DELAYED", "OVERDUE", "PAST_DUE"];

function mesmo(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();

async function token(): Promise<string | null> {
  const id = Deno.env.get("HOTMART_CLIENT_ID"), segredo = Deno.env.get("HOTMART_CLIENT_SECRET"), basic = Deno.env.get("HOTMART_BASIC");
  if (!id || !segredo || !basic) return null;
  const qs = new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: segredo });
  const r = await fetch(`${TOKEN_URL}?${qs}`, { method: "POST", headers: { Authorization: basic.startsWith("Basic ") ? basic : `Basic ${basic}` } });
  if (!r.ok) return null;
  return ((await r.json()) as { access_token?: string }).access_token ?? null;
}

type Item = { subscriber_code?: string; status?: string; plan?: { name?: string }; subscriber?: { email?: string } };

Deno.serve(async (req) => {
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const { data: tk } = await admin.from("painel_tokens").select("token").eq("nome", "cron").maybeSingle();
    if (!mesmo(req.headers.get("x-orbis-cron") ?? "", String((tk as { token?: string } | null)?.token ?? ""))) return json({ error: "nao_autorizado" }, 401);
    const b = await req.json().catch(() => ({})) as { cancelar?: string; manter?: string; email?: string; teste?: boolean };
    const cancelar = String(b.cancelar ?? "").trim(), manter = String(b.manter ?? "").trim(), email = norm(b.email);
    const ok = /^[A-Z0-9]{6,12}$/i;
    if (!ok.test(cancelar) || !ok.test(manter) || cancelar === manter || !email.includes("@")) return json({ error: "pedido_invalido" }, 400);

    const { count: segura } = await admin.from("subscriptions").select("id", { count: "exact", head: true }).eq("hotmart_subscription_id", cancelar);
    const t = await token();
    if (!t) return json({ error: "sem_credenciais" }, 500);
    const ler = async (c: string) => {
      const r = await fetch(`${API}?${new URLSearchParams({ subscriber_code: c })}`, { headers: { Authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(15000) });
      return r.ok ? (((await r.json()) as { items?: Item[] }).items ?? []).find((i) => i.subscriber_code === c) : undefined;
    };
    const [x, y] = [await ler(cancelar), await ler(manter)];
    const checagens = {
      cancelar_viva: VIVA.includes(String(x?.status ?? "")),
      manter_ativa: y?.status === "ACTIVE",
      mesmo_email: norm(x?.subscriber?.email) === email && norm(y?.subscriber?.email) === email,
      cancelar_nao_segura_acesso: (segura ?? 0) === 0,
    };
    const resumo = { cancelar: { status: x?.status ?? null, plano: x?.plan?.name ?? null }, manter: { status: y?.status ?? null, plano: y?.plan?.name ?? null }, checagens };
    if (!Object.values(checagens).every(Boolean)) return json({ ...resumo, cancelado: false, motivo: "checagem_falhou" });
    if (b.teste) return json({ ...resumo, cancelado: false, teste: true });

    const r = await fetch(`${API}/cancel`, {
      method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
      body: JSON.stringify({ subscriber_code: [cancelar], send_mail: false }), signal: AbortSignal.timeout(20000),
    });
    const texto = (await r.text().catch(() => "")).slice(0, 300);
    const depois = await ler(cancelar);
    console.log("hotmart-cancelar-duplicada", r.status, depois?.status ?? null);
    return json({ ...resumo, cancelado: r.ok, http: r.status, resposta: texto, status_depois: depois?.status ?? null });
  } catch (e) {
    console.error("hotmart-cancelar-duplicada", e instanceof Error ? e.message : "erro");
    return json({ error: "erro_interno" }, 500);
  }
});
