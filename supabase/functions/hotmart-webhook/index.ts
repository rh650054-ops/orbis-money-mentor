import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { diasDePro } from "./planos.ts";
import { cancelarNaHotmart, padroesParaCancelar, type AssinaturaAtiva } from "./cancelar-padrao.ts";
import { codigoDaAssinatura, fimDoPeriodo } from "./periodo.ts";
import { codigo, linhaDoEvento, semContato } from "./log-seguro.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-hotmart-hottok",
};

type Cliente = ReturnType<typeof createClient>;

const criarClienteServidor = (): Cliente =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

// RECEBIDO ≠ CONCLUÍDO (12/10/2026): o evento é marcado em processed_hotmart_events
// logo no início (trava contra a Hotmart reenviar no meio). Se QUALQUER gravação que
// libera ou tira acesso falhar depois, a marca é apagada e a resposta é 500 — assim a
// Hotmart reenvia e o reenvio é processado de novo, em vez de cair em "duplicado".
// Reprocessar é seguro: as gravações usam valores absolutos (upsert por user_id,
// pro_conceder/banco_extra_registrar fazem upsert).
class FalhaGravacao extends Error {
  constructor(public etapa: string, causa: unknown) {
    super(`${etapa}: ${(causa as { message?: string })?.message ?? String(causa)}`.slice(0, 300));
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lança FalhaGravacao se a chamada ao Supabase devolveu { error }. */
function exigir(etapa: string, r: { error: unknown }) {
  if (r.error) throw new FalhaGravacao(etapa, r.error);
}

export async function tratarHotmart(req: Request, criarCliente: () => Cliente = criarClienteServidor): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  let supabase: Cliente | null = null;
  let eventoMarcado: string | null = null;
  try {
    // Validate Hotmart hottok
    const hottok = req.headers.get("x-hotmart-hottok");
    const expectedHottok = Deno.env.get("HOTMART_HOTTOK");

    // FAIL-CLOSED: sem o segredo configurado OU com hottok inválido, rejeita.
    if (!expectedHottok || hottok !== expectedHottok) {
      console.error("hotmart-webhook: hottok inválido ou HOTMART_HOTTOK ausente — rejeitado");
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const payload = await req.json();

    const event = payload.event || payload.data?.event;
    const buyerEmail = payload.data?.buyer?.email || payload.buyer?.email;
    const buyerDoc = payload.data?.buyer?.document || payload.buyer?.document;
    const purchaseId = payload.data?.purchase?.transaction || payload.purchase?.transaction || "";
    // 04/11: cancellations carry the code in data.subscriber.code (32 of 57 were unidentified)
    const subscriptionId = codigoDaAssinatura(payload);
    // Logs carry technical identifiers only (26/11): never the buyer's name, e-mail, CPF or phone.
    // The whole event stays in hotmart_eventos, found by the transaction.
    const idsDoLog = {
      evento: event, id: payload.id ?? payload.data?.id, transacao: purchaseId, assinatura: subscriptionId,
      oferta: payload.data?.purchase?.offer?.code ?? payload.purchase?.offer?.code,
    };
    console.log("hotmart-webhook: event received", linhaDoEvento(idsDoLog));

    // ===== ORIGEM E DINHEIRO DA VENDA (23/08/2026) =====
    // A Hotmart manda quem indicou e quanto entrou — e a gente ignorava tudo isso.
    // Sem esses campos era impossível auditar comissão de afiliado: o painel só
    // conseguia atribuir venda por e-mail de lead, e quem comprou por link de
    // afiliado DA HOTMART não aparecia pra ninguém.
    const compra = payload.data?.purchase ?? payload.purchase ?? {};
    const afiliados = payload.data?.affiliates ?? payload.affiliates ?? [];
    const afiliado = Array.isArray(afiliados) && afiliados.length > 0 ? afiliados[0] : null;
    const afiliadoNome = afiliado?.name ?? afiliado?.affiliate_name ?? null;
    const afiliadoCodigo = afiliado?.affiliate_code ?? afiliado?.code ?? null;
    const origemSrc =
      compra?.origin?.src ?? compra?.origin?.sck ?? compra?.origin?.xcod ??
      compra?.sck ?? compra?.src ?? null;
    // CUPOM DO PARCEIRO (12/09/2026): quando a pessoa compra pelo link do influenciador,
    // a Hotmart aplica um cupom e manda o NOME dele na oferta (ex: offer.name = "ZECK5").
    // Essa é a prova mais forte de quem fez a venda — vale mais que o e-mail do formulário,
    // porque não depende de a pessoa assinar com o mesmo e-mail que cadastrou.
    const cupomOferta = (compra?.offer?.name ?? "").toString().trim().toUpperCase() || null;
    const valorVenda =
      compra?.price?.value ?? compra?.full_price?.value ?? compra?.offer?.price?.value ?? null;
    const moedaVenda =
      compra?.price?.currency_value ?? compra?.price?.currency_code ??
      compra?.full_price?.currency_value ?? null;
    const buyerNome = payload.data?.buyer?.name ?? payload.buyer?.name ?? null;

    // Clean CPF (remove non-digits)
    const buyerCpf = buyerDoc ? buyerDoc.replace(/\D/g, "") : null;

    supabase = criarCliente();

    // IDEMPOTENCIA: a Hotmart reenvia o mesmo evento em timeout/erro. Registra o evento;
    // se ja foi processado, ignora (evita estender assinatura 2x ou ressuscitar cancelada).
    const eventId = String(
      payload.id ??
        payload.data?.id ??
        `${purchaseId}:${event}:${payload.creation_date ?? payload.data?.purchase?.approved_date ?? ""}`
    );
    const { error: dupErr } = await supabase
      .from("processed_hotmart_events")
      .insert({ event_id: eventId, event_type: event, purchase_id: purchaseId });
    if (dupErr) {
      if ((dupErr as { code?: string }).code === "23505") {
        console.log("hotmart-webhook: evento duplicado ignorado", codigo(eventId, 200));
        return new Response(JSON.stringify({ status: "duplicate" }), { headers: corsHeaders });
      }
      console.error("hotmart-webhook: dedup falhou (seguindo)", semContato((dupErr as { message?: string }).message));
    } else {
      eventoMarcado = eventId;
    }

    // ===== CAIXA-PRETA DA VENDA =====
    // Guarda o evento INTEIRO antes de processar. Se o processamento falhar depois,
    // o dado não se perde — dá pra reprocessar na mão. E é isso que permite auditar
    // comissão: origem, afiliado e valor de cada venda ficam registrados pra sempre.
    let ehRenovacao: boolean | null = null;
    try {
      if (buyerEmail || buyerCpf) {
        const { data: jaExiste } = await supabase
          .from("subscriptions")
          .select("id")
          .eq("hotmart_subscription_id", subscriptionId)
          .maybeSingle();
        ehRenovacao = subscriptionId ? !!jaExiste : null;
      }
    } catch { /* renovação é informativo — nunca derruba o webhook */ }

    // 04/12 (Rick, "vinculação segura"): the app's checkout link carries xcod = the id of the
    // account that tapped "Assinar". That is the strongest evidence of whose payment it is, so it
    // comes FIRST; CPF / e-mail (orbis_achar_usuario) only when there is no valid xcod. Before,
    // CPF / e-mail came first and a family member's CPF sent the access to the wrong account
    // (1 of 79 payments with xcod in the last 90 days). A divergence is logged, without contact data.
    let userId: string | null = null;
    const xcod = String(compra?.origin?.xcod ?? compra?.xcod ?? payload.purchase?.origin?.xcod ?? "").trim();
    if (UUID_RE.test(xcod)) {
      // Erro na busca NÃO pode virar "compra sem dono": falha e a Hotmart reenvia.
      const r = await supabase.from("profiles").select("user_id").eq("user_id", xcod).maybeSingle();
      exigir("busca pelo xcod", r);
      const achadoXcod = (r.data as { user_id?: string } | null)?.user_id;
      if (achadoXcod) userId = String(achadoXcod);
    }
    // BUSCA UNIFICADA (v16): orbis_achar_usuario acha o dono por CPF (perfil, só se for de UMA conta)
    // e por E-MAIL sem diferenciar maiúsculas — no perfil E no e-mail de LOGIN (auth.users).
    let achadoDados: string | null = null;
    try {
      const { data: achado, error: achadoErr } = await supabase.rpc("orbis_achar_usuario", {
        p_email: buyerEmail ?? "",
        p_cpf: buyerCpf ?? "",
      });
      if (achadoErr) console.error("orbis_achar_usuario erro:", semContato(achadoErr.message));
      if (achado) achadoDados = String(achado);
    } catch (e) {
      console.error("orbis_achar_usuario exceção:", semContato(e, 200));
    }
    // Two different accounts (the app link says one, the buyer's CPF/e-mail another): never link
    // automatically. The purchase goes to the unlinked queue (admin claim), access is not given to
    // either, and nothing about the buyer is logged. A forged xcod can never take over a payment
    // whose buyer data points to someone else.
    let divergente = false;
    if (userId && achadoDados && achadoDados !== userId) {
      console.log("hotmart-webhook: xcod e CPF/e-mail apontam contas diferentes; não vinculado (fila de compras sem dono)");
      userId = null;
      divergente = true;
    } else if (!userId) userId = achadoDados;
    else console.log("achado pelo xcod");

    // Grava a caixa-preta agora que já sabemos de quem é (userId pode ser null).
    try {
      await supabase.from("hotmart_eventos").insert({
        event_id: eventId,
        event_type: event,
        purchase_id: purchaseId,
        subscription_id: subscriptionId,
        buyer_email: buyerEmail || null,
        buyer_cpf: buyerCpf || null,
        buyer_nome: buyerNome,
        valor: valorVenda,
        moeda: moedaVenda,
        afiliado_nome: afiliadoNome,
        afiliado_codigo: afiliadoCodigo,
        origem_src: origemSrc,
        eh_renovacao: ehRenovacao,
        user_id: userId,
        payload,
      });
    } catch (e) {
      console.error("hotmart_eventos: falhou ao registrar (seguindo)", semContato(e, 200));
    }

    // CARIMBO DA ORIGEM: se a venda veio com cupom de parceiro e o perfil ainda não tem
    // origem, grava agora. O carimbo é permanente (só preenche quando está vazio), então
    // nunca rouba uma venda de outro parceiro.
    if (userId && cupomOferta) {
      try {
        const { data: parceiro } = await supabase
          .from("parceiros")
          .select("code")
          .ilike("code", cupomOferta)
          .maybeSingle();
        if (parceiro?.code) {
          await supabase
            .from("profiles")
            .update({ origem_ref: parceiro.code, origem_fixada_em: new Date().toISOString() })
            .eq("user_id", userId)
            .is("origem_ref", null);
        }
      } catch (e) {
        console.error("carimbo de origem falhou (seguindo)", semContato(e, 200));
      }
    }

    // BANCO EXTRA (03/10/2026): oferta 3nnrr1xn (R$ 12,90, desde 06/10) e a antiga otgozkn9
    // (R$ 10, mantida pras contas de cortesia), do mesmo produto.
    // Trilho próprio e SAI ANTES de tudo: não pode renovar nem cancelar a
    // assinatura principal (uma compra de R$ 10 não estende o plano cheio, e
    // cancelar o banco extra não derruba o app). Cada assinatura ativa = 1 vaga.
    // O cancelamento de assinatura chega SEM a oferta (só o código do assinante,
    // em data.subscriber.code): se esse código é de um banco extra — e não da
    // assinatura principal — também cai aqui.
    const BANCO_EXTRA_OFFERS = new Set(["3nnrr1xn", "otgozkn9"]);
    const assinanteCod = subscriptionId;
    const evBx = String(event || "").toUpperCase();
    let bxDono: string | null = null;
    let ehBancoExtra = BANCO_EXTRA_OFFERS.has(String(compra?.offer?.code ?? "").trim());
    if (!ehBancoExtra && assinanteCod && evBx.includes("CANCELLATION")) {
      const [{ data: bx }, { data: principal }] = await Promise.all([
        supabase.from("bancos_extra_compras").select("user_id").eq("chave", assinanteCod).maybeSingle(),
        supabase.from("subscriptions").select("id").eq("hotmart_subscription_id", assinanteCod).maybeSingle(),
      ]);
      if (bx?.user_id && !principal) { ehBancoExtra = true; bxDono = String(bx.user_id); }
    }
    if (ehBancoExtra) {
      const liga = evBx.includes("PURCHASE_APPROVED") || evBx.includes("PURCHASE_COMPLETE") || evBx.includes("SUBSCRIPTION_RENEWAL");
      const desliga = evBx.includes("SUBSCRIPTION_CANCELLATION") || evBx.includes("PURCHASE_REFUNDED") || evBx.includes("PURCHASE_CHARGEBACK");
      const dono = userId ?? bxDono;
      if (!dono) {
        // fica na caixa-preta (hotmart_eventos); NÃO vai pra unlinked_purchases,
        // senão o cadastro reivindicaria como se fosse a assinatura principal
        console.error("banco extra: comprador não identificado — liberar à mão", linhaDoEvento(idsDoLog));
        return new Response(JSON.stringify({ status: "banco_extra_sem_dono" }), { headers: corsHeaders });
      }
      if (liga || desliga) {
        const ate = new Date();
        ate.setDate(ate.getDate() + 33); // 30 dias + 3 de tolerância
        const { error: bxErr } = await supabase.rpc("banco_extra_registrar", {
          p_user: dono, p_chave: assinanteCod || purchaseId, p_ativo: liga, p_ate: ate.toISOString(),
        });
        exigir("banco_extra_registrar", { error: bxErr });
        console.log(`Banco extra ${liga ? "liberado" : "retirado"} para ${dono}`);

        // BUG-005 (08/10/2026): a compra caiu numa conta que NÃO consegue usar o banco
        // (teste expirado, sem cortesia, sem Pro) — típico de cadastro duplicado: a
        // Hotmart casou pelo CPF com a conta velha, e a pessoa usa outra. Antes isso
        // passava em silêncio como "banco_extra_ok". Agora grava em unlinked_purchases
        // (a lista de pendências do admin) e grita no log, sem desfazer a liberação.
        if (liga) {
          try {
            const { data: podeUsar } = await supabase.rpc("orbis_pro_ativo", { p_user: dono });
            const { data: perfil } = await supabase.from("profiles")
              .select("plan_status, billing_exempt").eq("user_id", dono).maybeSingle();
            const contaMorta = perfil && perfil.plan_status === "expired" && !perfil.billing_exempt && podeUsar !== true;
            if (contaMorta) {
              console.error(`BANCO_EXTRA_EM_CONTA_EXPIRADA user=${dono} transacao=${codigo(purchaseId) ?? "?"} assinatura=${codigo(subscriptionId) ?? "?"} — provável cadastro duplicado; conferir no admin`);
              await supabase.from("unlinked_purchases").insert({
                buyer_email: buyerEmail || null, buyer_cpf: buyerCpf || null,
                hotmart_purchase_id: purchaseId, hotmart_subscription_id: subscriptionId,
                event_type: `${event}:BANCO_EXTRA_CONTA_EXPIRADA`, payload,
                linked_at: new Date().toISOString(), linked_to_user_id: dono,
              });
            }
          } catch (e) {
            console.error("checagem conta expirada falhou (seguindo)", semContato(e, 200));
          }
        }
      }
      return new Response(JSON.stringify({ status: "banco_extra_ok" }), { headers: corsHeaders });
    }

    // If can't identify user, store as unlinked.
    // NÃO é beco sem saída: o gatilho trg_reivindicar_compras (profiles) reivindica
    // esta compra automaticamente quando a pessoa se cadastrar com o mesmo
    // e-mail/CPF — ela já entra como pagante, sem ninguém precisar mexer.
    if (!userId) {
      console.log("Could not identify user, storing as unlinked purchase");
      exigir("unlinked_purchases", await supabase.from("unlinked_purchases").insert({
        buyer_email: buyerEmail || null,
        buyer_cpf: buyerCpf || null,
        hotmart_purchase_id: purchaseId,
        hotmart_subscription_id: subscriptionId,
        // 04/12: marked so the admin sees it needs a decision (two accounts claim this payment)
        event_type: divergente ? `${event}:CONTAS_DIVERGENTES` : event,
        payload,
      }));
      return new Response(JSON.stringify({ status: "unlinked" }), {
        headers: corsHeaders,
      });
    }

    // VANT PRO (02/10/2026): the Pro plans are OFFERS of this same product, so they
    // land here, not in hotmart-pro. offer.code tells them apart. Annual pays once a
    // year: its period must be 365 days, or the buyer is locked out after a month.
    // Ofertas e nome do plano: planos.ts (19/10: oferta nova do anual caiu fora da lista).
    const offerCode = String(compra?.offer?.code ?? "").trim();
    const planoNome = String(payload.data?.subscription?.plan?.name ?? "");
    const proDays = diasDePro(offerCode, planoNome);

    // 04/11: fixed due day — the period ends on Hotmart's next charge date; access is blocked
    // 3 days after it (grace) by expire_overdue_subscriptions. Before: now()+30 on every event.
    const now = new Date();
    const periodEnd = fimDoPeriodo(compra?.date_next_charge, proDays ?? 30, now);
    const graceEnd = new Date(periodEnd);
    graceEnd.setDate(graceEnd.getDate() + 3);

    // Handle events
    const eventNormalized = (event || "").toUpperCase();

    if (
      eventNormalized.includes("PURCHASE_APPROVED") ||
      eventNormalized.includes("PURCHASE_COMPLETE") ||
      eventNormalized.includes("SUBSCRIPTION_RENEWAL")
    ) {
      // 04/11: one function decides (subscription code + fixed due day). COMPLETE never revives a
      // cancelled row, and another subscription's event never shortens access paid further ahead.
      const { data: resAtivar, error: eAtivar } = await supabase.rpc("hotmart_acesso_aplicar", {
        p_user: userId, p_acao: "ativar", p_sub: subscriptionId || null, p_purchase: purchaseId || null,
        p_fim: periodEnd.toISOString(), p_complete: eventNormalized.includes("PURCHASE_COMPLETE"),
      });
      exigir("hotmart_acesso_aplicar", { error: eAtivar });
      if (resAtivar === "complete_ignorado") {
        console.log(`hotmart-webhook: COMPLETE ignored, subscription was cancelled (user ${userId})`);
        return new Response(JSON.stringify({ status: "ok", acesso: resAtivar }), { headers: corsHeaders });
      }

      if (proDays) {
        const { error: proErr } = await supabase.rpc("pro_conceder", {
          p_user: userId, p_origem: "hotmart",
          p_codigo: subscriptionId || null, p_produto: offerCode,
          p_ate: graceEnd.toISOString(),
        });
        exigir("pro_conceder", { error: proErr });
        console.log(`Vant Pro (${offerCode}) on for user ${userId}`);

        // Upgrade: o débito automático do plano padrão (R$ 29,90) sai (Rick, 19/10).
        try {
          const { data: ativas } = await supabase.from("orbis_hotmart_assinatura")
            .select("subscription_id, oferta_codigo, plano").eq("user_id", userId).eq("status_hotmart", "ACTIVE");
          const codigos = padroesParaCancelar((ativas ?? []) as AssinaturaAtiva[], subscriptionId);
          const r = await cancelarNaHotmart(codigos, (k) => Deno.env.get(k));
          if (r.cancelados.length) console.log(`hotmart-webhook: padrão cancelado no upgrade ${r.cancelados.join(",")} (user ${userId})`);
          if (r.naMao.length) console.warn(`hotmart-webhook: CANCELAR NA MÃO ${r.naMao.join(",")} (user ${userId}): ${r.motivo}`);
        } catch (e) {
          console.warn("hotmart-webhook: cancelar padrão no upgrade falhou", semContato(e instanceof Error ? e.message : e));
        }
      }

      console.log(`Subscription activated for user ${userId}`);
    } else if (
      eventNormalized.includes("PURCHASE_DELAYED") ||
      eventNormalized.includes("PURCHASE_PROTEST")
    ) {
      // Past due: only the subscription that holds the access; the end stays (blocked on the 3rd day)
      const { error: eAtr } = await supabase.rpc("hotmart_acesso_aplicar", {
        p_user: userId, p_acao: "atrasar", p_sub: subscriptionId || null, p_purchase: purchaseId || null,
      });
      exigir("hotmart_acesso_aplicar", { error: eAtr });

      console.log(`Subscription past_due for user ${userId}`);
    } else if (
      eventNormalized.includes("SUBSCRIPTION_CANCELLATION") ||
      eventNormalized.includes("PURCHASE_REFUNDED") ||
      eventNormalized.includes("PURCHASE_CHARGEBACK")
    ) {
      // Cancel: only the subscription that holds the access. Another live Hotmart subscription of the
      // same person takes over instead of cutting access (an upgrader's old plan being cancelled).
      const { data: resCanc, error: eCanc } = await supabase.rpc("hotmart_acesso_aplicar", {
        p_user: userId, p_acao: "cancelar", p_sub: subscriptionId || null, p_purchase: purchaseId || null,
      });
      exigir("hotmart_acesso_aplicar", { error: eCanc });

      // Pro goes away only when THIS subscription is the Pro one (offer code, or the code saved with the Pro).
      // Cancellations come without the offer, so before the Pro was never revoked by them.
      const rPro = await supabase.from("orbis_pro").select("assinante_codigo").eq("user_id", userId).maybeSingle();
      const codigoPro = (rPro.data as { assinante_codigo?: string | null } | null)?.assinante_codigo ?? null;
      const ehDoPro = (!!subscriptionId && codigoPro === subscriptionId) || (!!proDays && (!codigoPro || codigoPro === subscriptionId));
      if (ehDoPro) {
        const { error: proErr } = await supabase.rpc("pro_revogar", { p_user: userId });
        exigir("pro_revogar", { error: proErr });
      }
      console.log(`hotmart-webhook: cancel → ${String(resCanc)} (pro revogado: ${ehDoPro})`);

      console.log(`Subscription canceled for user ${userId}`);
    }

    return new Response(JSON.stringify({ status: "ok" }), {
      headers: corsHeaders,
    });
  } catch (error) {
    console.error("Webhook error:", semContato(error instanceof Error ? error.message : error));
    // Não concluiu: libera o evento pra Hotmart reenviar (senão o reenvio vira "duplicado").
    if (supabase && eventoMarcado) {
      const { error: libErr } = await supabase.from("processed_hotmart_events").delete().eq("event_id", eventoMarcado);
      if (libErr) console.error(`hotmart-webhook: NÃO liberou o evento ${codigo(eventoMarcado, 200)} pra reenvio — reprocessar à mão`, semContato(libErr.message));
    }
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: corsHeaders,
    });
  }
}

Deno.serve((req) => tratarHotmart(req));
