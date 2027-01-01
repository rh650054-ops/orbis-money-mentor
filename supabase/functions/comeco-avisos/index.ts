// Vant — comeco-avisos. Every 5 minutes: calls whoever asked for a notice in the free days.
// 01/01/2027: and the subscriber who stopped selling (volta_avisos_pegar, 3rd and 7th working day).
// The database decides who and marks before sending, so nobody is called twice.
// The push goes EMPTY: the words are on the phone. No name, goal or phone number leaves the server.
// Door: header x-orbis-cron (painel_tokens, nome = 'cron').
// The notice key is made here on the first round and kept in a table only the server reads.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cabecalhoVapid, destinoValido, novaChave, publicaDe, type ChaveVapid } from "./vapid.ts";

export interface Deps {
  tokenCron: () => Promise<string | null>;
  /** reads the stored key; with an argument, stores it if there is none yet and answers the one that stayed */
  chave: (nova?: ChaveVapid) => Promise<ChaveVapid | null>;
  pegar: () => Promise<{ user_id: string; endpoint: string }[]>;
  /** who stopped selling; a failure here never holds the notices of the start, already marked as sent */
  pegarVolta?: () => Promise<{ user_id: string; endpoint: string }[]>;
  morto: (userId: string) => Promise<void>;
  enviar: typeof fetch;
}
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

function depsDoServidor(): Deps {
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  return {
    tokenCron: async () => { const { data } = await db.from("painel_tokens").select("token").eq("nome", "cron").maybeSingle(); return data?.token ? String(data.token) : null; },
    chave: async (nova) => {
      const { data, error } = await db.rpc("comeco_chave_do_aviso", nova ? { p_privada: nova, p_publica: publicaDe(nova) } : {});
      if (error) throw error;
      return (data as ChaveVapid | null) ?? null;
    },
    pegar: async () => { const { data, error } = await db.rpc("comeco_avisos_pegar"); if (error) throw error; return data ?? []; },
    pegarVolta: async () => { const { data, error } = await db.rpc("volta_avisos_pegar"); if (error) throw error; return data ?? []; },
    morto: async (u) => { const { error } = await db.rpc("comeco_aviso_morto", { p_user: u }); if (error) throw error; },
    enviar: fetch,
  };
}

export async function tratarAvisos(req: Request, deps: Deps = depsDoServidor()): Promise<Response> {
  if (req.method !== "POST") return json({ error: "metodo" }, 405);
  try {
    const esperado = await deps.tokenCron();
    if (!esperado || req.headers.get("x-orbis-cron") !== esperado) return json({ error: "nao_autorizado" }, 401);
    // without the key nobody is marked as called: the round stops before choosing who
    const chave = (await deps.chave()) ?? (await deps.chave(await novaChave()));
    if (!chave) return json({ ok: true, motivo: "sem_chave", enviados: 0 });
    const r = { chamar: 0, enviados: 0, desligados: 0, falhas: 0 };
    const lista = [...await deps.pegar(), ...await (deps.pegarVolta?.() ?? Promise.resolve([])).catch((e: unknown) => { console.error("volta-avisos:", String(e).slice(0, 200)); return []; })];
    r.chamar = lista.length;
    await Promise.all(lista.map(async (p) => {
      try {
        if (!destinoValido(p.endpoint)) { await deps.morto(p.user_id); r.desligados++; return; }
        const resposta = await deps.enviar(p.endpoint, {
          method: "POST", redirect: "error",
          headers: { TTL: "3600", Urgency: "high", Authorization: await cabecalhoVapid(chave, p.endpoint) },
        });
        if (resposta.ok) r.enviados++;
        else if (resposta.status === 404 || resposta.status === 410) { await deps.morto(p.user_id); r.desligados++; } // notice turned off on the phone
        else { r.falhas++; console.error("comeco-avisos:", resposta.status); }
      } catch (e) { r.falhas++; console.error("comeco-avisos:", String(e).slice(0, 200)); }
    }));
    return json({ ok: true, ...r });
  } catch (e) {
    console.error("comeco-avisos:", String(e).slice(0, 300));
    return json({ error: "interno" }, 500);
  }
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve((req) => tratarAvisos(req));
