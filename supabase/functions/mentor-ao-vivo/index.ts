// VANT — mentor-ao-vivo: opens a live voice conversation (OpenAI Realtime over WebRTC).
// The app sends its connection offer; the key stays here; only the answer goes back.
// TEST (Rick, 25/12/2026): answers only the accounts in CONTAS_DO_TESTE. Before opening it to
// every seller: the disclosure text (Mentor = Anthropic thinks, OpenAI hears and speaks) has to
// change, because here OpenAI thinks too, and the end of a conversation has to be enforced here
// and not only by the app.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { iaPermitidaNoServidor, respostaSemConsentimentoIa } from "../_shared/consentimento-ia.ts";
import { contextoSemLocal } from "../_shared/ia-so-o-divulgado.ts";
import { CUSTO_RESERVADO_USD, custoAoVivo, instrucoesAoVivo, MODELO_AO_VIVO, segundosLiberados, sessaoAoVivo, somarUso, USO_ZERO } from "../_shared/mentor-ao-vivo.ts";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const OPENAI = "https://api.openai.com/v1/realtime/calls";
const SERVICO = "realtime_openai";
/** SHA-256 of the user ids allowed in the test. */
const CONTAS_DO_TESTE: readonly string[] = ["9f59375bd7fb5e69b86616ad8f71af4afe8796fab8d95a981b51c3ca9365d7cb"];

const sha256 = async (t: string): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const inicioDoMes = (): string => `${new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7)}-01T03:00:00Z`; // São Paulo

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const auth = req.headers.get("Authorization") ?? "";
  if (!(await iaPermitidaNoServidor(auth))) return respostaSemConsentimentoIa(cors);
  try {
    const supa = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", { global: { headers: { Authorization: auth } } });
    const { data: u } = await supa.auth.getUser();
    const uid = u?.user?.id;
    if (!uid) return json({ error: "login_necessario" }, 401);
    if (!CONTAS_DO_TESTE.includes(await sha256(uid))) return json({ liberado: false });

    const chave = Deno.env.get("OPENAI_API_KEY") ?? "";
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const corpo = await req.json().catch(() => ({})) as Record<string, unknown>;

    // ---- End: hang up and replace the reserved cost with the real one ----
    if (typeof corpo.fim === "string") {
      if (/^rtc_[\w-]{4,80}$/.test(String(corpo.chamada ?? ""))) {
        await fetch(`${OPENAI}/${corpo.chamada}/hangup`, { method: "POST", headers: { authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(8000) }).catch(() => null);
      }
      const usos = Array.isArray(corpo.usos) ? corpo.usos.slice(0, 200) : [];
      const custo = custoAoVivo(usos.reduce((t, x) => somarUso(t, x), USO_ZERO));
      const { data: linha } = await admin.from("ai_custos").select("id, ts").eq("id", corpo.fim).eq("user_id", uid).eq("servico", SERVICO).maybeSingle();
      if (linha) {
        const seg = Math.max(1, Math.round((Date.now() - Date.parse(linha.ts)) / 1000)); // our clock, not the phone's
        await admin.from("ai_custos").update({ qtd: seg, custo_usd: Math.round(custo * 1e6) / 1e6 }).eq("id", linha.id).eq("unidade", "segundos_reservados");
        await admin.from("ai_custos").update({ unidade: "segundos" }).eq("id", linha.id);
      }
      return json({ ok: true });
    }

    // ---- Start ----
    const sdp = typeof corpo.sdp === "string" ? corpo.sdp : "";
    if (!sdp.startsWith("v=0") || sdp.length > 40_000) return json({ error: "sdp_invalido" }, 400);
    const { data: gastos, error: erroGastos } = await admin.from("ai_custos").select("user_id, qtd, custo_usd").eq("servico", SERVICO).gte("ts", inicioDoMes()).limit(10_000);
    if (erroGastos) return json({ error: "limite_nao_conferido" }, 503); // no check, no spending
    const linhas = (gastos ?? []) as { user_id: string | null; qtd: number; custo_usd: number }[];
    const segundos = segundosLiberados({
      usadosDele: linhas.filter((l) => l.user_id === uid).reduce((s, l) => s + Number(l.qtd || 0), 0),
      gastoDoApp: linhas.reduce((s, l) => s + Number(l.custo_usd || 0), 0),
    });
    if (!segundos) return json({ liberado: false, motivo: "limite_do_mes" });

    const { data: reserva, error: erroReserva } = await admin.from("ai_custos")
      .insert({ user_id: uid, servico: SERVICO, modelo: MODELO_AO_VIVO, qtd: segundos, unidade: "segundos_reservados", custo_usd: CUSTO_RESERVADO_USD })
      .select("id").single();
    if (erroReserva || !reserva) return json({ error: "limite_nao_conferido" }, 503);

    const { data: kb } = await admin.rpc("orbis_conhecimento");
    const form = new FormData();
    form.set("sdp", sdp);
    form.set("session", JSON.stringify(sessaoAoVivo({
      instrucoes: instrucoesAoVivo(contextoSemLocal(corpo.context), String(kb ?? "")),
      feminina: corpo.voz_sexo === "f",
    })));
    const r = await fetch(OPENAI, {
      method: "POST",
      headers: { authorization: `Bearer ${chave}`, "OpenAI-Safety-Identifier": (await sha256(`vant:${uid}`)).slice(0, 32) },
      body: form,
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (!r?.ok) {
      console.error("mentor-ao-vivo: OpenAI", r?.status ?? "sem resposta", (await r?.text().catch(() => ""))?.slice(0, 300) ?? "");
      await admin.from("ai_custos").delete().eq("id", reserva.id); // nothing was opened, nothing was spent
      return json({ error: "ao_vivo_indisponivel" }, 502);
    }
    return json({ liberado: true, sdp: await r.text(), chamada: (r.headers.get("location") ?? "").split("/").pop() ?? "", conversa: reserva.id, segundos });
  } catch (e) {
    console.error("mentor-ao-vivo:", String(e).slice(0, 200));
    return json({ error: "ao_vivo_indisponivel" }, 500);
  }
});
