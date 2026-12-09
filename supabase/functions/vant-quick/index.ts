// Vant — vant-quick. Called by the iPhone's VANT Quick (home screen widget / lock screen Live
// Activity) in the background, with NO user session: the proof of who is calling is the device
// credential (Authorization: Bearer vq1_...), checked in the database (vant_quick_executar):
// only its SHA-256 is stored there, it is scoped to "quick sale / approach / today's panel" of its
// own account, expires, and is revoked on sign-out or account switch.
// verify_jwt = false in config.toml (there is no Supabase JWT on this path).
//
// It decides nothing itself: the rules (DEFCON running, block not paused, the account's own quick
// sale value, usage limits, idempotency by the tap's id) live in SQL, so the widget, the app and the
// tests apply the same ones. It never logs the token.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface Banco {
  rpc(nome: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}
export interface Deps { db: Banco }

const ACOES = new Set(["venda", "abordagem", "painel", "status", "sincronizar"]);
const ORIGENS = new Set(["widget", "atividade"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^vq1_[0-9a-f]{64}$/;
/** A quick sale option as the server names it (vant_quick_opcoes): product/tier, a value of today's sales, or the config. */
const OPCAO = /^(p:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9]{1,3}|v:[0-9]{1,7}|c)$/;

/** HTTP status of each refusal: the iPhone shows the reason and never calls a refusal "confirmed". */
const STATUS: Record<string, number> = {
  credencial_invalida: 401, credencial_expirada: 401,
  desativado: 503, bloqueado: 403,
  rapido_demais: 429, limite_do_dia: 429,
  encerrada: 409,
  sem_defcon: 409, defcon_nao_habilitado: 409, atualize_outro_aparelho: 409, bloco_parado: 409, sem_valor: 409,
  opcao_indisponivel: 409, opcao_mudou: 409,
  acao_invalida: 400, origem_invalida: 400, id_obrigatorio: 400,
};

const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function tratarVantQuick(req: Request, deps: Deps = depsDoServidor()): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, motivo: "metodo" }, 405);
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!TOKEN.test(token)) return json({ ok: false, motivo: "credencial_invalida" }, 401);
  const corpo = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const acao = typeof corpo?.acao === "string" ? corpo.acao : "";
  const origem = typeof corpo?.origem === "string" ? corpo.origem : "widget";
  const id = typeof corpo?.id === "string" ? corpo.id.toLowerCase() : null;
  if (!ACOES.has(acao) || !ORIGENS.has(origem)) return json({ ok: false, motivo: "acao_invalida" }, 400);
  if (acao !== "painel" && (!id || !UUID.test(id))) return json({ ok: false, motivo: "id_obrigatorio" }, 400);
  // 05/12 (build 46): a quick sale kept on the phone without a connection, with everything of the
  // moment of the tap. The SQL validates (48 h, session, closed ranking, price limits) and either
  // writes it at its original time or keeps it for review; never two copies (the id is the sale's).
  if (acao === "sincronizar") return sincronizar(token, id as string, origem, corpo ?? {}, deps);
  // the option the button showed and its price: the SQL rebuilds the options and charges its own
  // (build 31 sends neither: the first option, the one its button shows)
  const opcao = acao === "venda" && typeof corpo?.opcao === "string" ? corpo.opcao : null;
  const valor = acao === "venda" && typeof corpo?.valor === "number" && Number.isFinite(corpo.valor) ? corpo.valor : null;
  if (opcao !== null && !OPCAO.test(opcao)) return json({ ok: false, motivo: "opcao_indisponivel" }, 409);

  const args: Record<string, unknown> = { p_token: token, p_acao: acao, p_id: acao === "painel" ? null : id, p_origem: origem };
  if (opcao !== null) args.p_opcao = opcao;
  if (valor !== null) args.p_valor = valor;
  const { data, error } = await deps.db.rpc("vant_quick_executar", args);
  if (error) {
    // the database did not answer: the tap's outcome is UNKNOWN; the iPhone resends the same id
    console.error("vant-quick: database error", acao);
    return json({ ok: false, motivo: "inconclusivo" }, 503);
  }
  const r = (data ?? {}) as { ok?: boolean; motivo?: string };
  if (r.ok) return json(r, 200);
  return json(r, STATUS[r.motivo ?? ""] ?? 400);
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const texto = (v: unknown, re: RegExp) => (typeof v === "string" && re.test(v) ? v : null);

async function sincronizar(token: string, id: string, origem: string, c: Record<string, unknown>, deps: Deps): Promise<Response> {
  const quando = num(c.quando);
  const valor = num(c.valor);
  if (quando === null || valor === null) return json({ ok: false, motivo: "revisao_horario" }, 409);
  // 09/12: the phone keeps the block NUMBER the panel showed it ("bloco" = current_block_index + 1,
  // counted from 1) and sends it back as it is; the SQL takes the block INDEX (from 0). Passed through
  // unchanged, a sale kept in block 3 was written in block 4, and one of the last block pointed to a
  // block that does not exist. Converted here, so the builds already installed are fixed too.
  // Not a whole number from 1 up: no block is sent and the SQL uses the session's current one.
  const numero = num(c.bloco);
  const indice = numero !== null && Number.isInteger(numero) && numero >= 1 ? numero - 1 : null;
  const args: Record<string, unknown> = {
    p_token: token, p_id: id, p_origem: origem, p_quando: new Date(quando).toISOString(), p_valor: valor,
    p_metodo: texto(c.metodo, /^(pix|dinheiro|cartao)$/), p_produto: texto(c.produto, UUID),
    p_qtd: num(c.qtd), p_sessao: texto(c.sessao, UUID), p_bloco: indice, p_opcao: texto(c.opcao, OPCAO),
  };
  const { data, error } = await deps.db.rpc("vant_quick_sincronizar", args);
  if (error) {
    console.error("vant-quick: database error", "sincronizar");
    return json({ ok: false, motivo: "inconclusivo" }, 503);   // stays kept on the phone
  }
  const r = (data ?? {}) as { ok?: boolean; motivo?: string };
  if (r.ok) return json(r, 200);
  return json(r, String(r.motivo).startsWith("revisao_") ? 409 : STATUS[r.motivo ?? ""] ?? 400);
}

let doServidor: Deps | null = null;
function depsDoServidor(): Deps {
  if (doServidor) return doServidor;
  const env = (k: string) => Deno.env.get(k) ?? "";
  const c = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  doServidor = { db: { rpc: (nome, args) => c.rpc(nome, args) } };
  return doServidor;
}

if (typeof Deno !== "undefined" && typeof Deno.serve === "function") Deno.serve((req) => tratarVantQuick(req));
