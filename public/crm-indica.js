/* ============================================================
   CRM da Vant — VANT Indica (30/11/2026), dentro da aba Afiliados.
   Indicadores do programa, fila de saques, alertas de fraude e o kit de divulgação.
   Quem vê: admin e comercial (leitura). Quem aprova, paga, resolve alertas e edita o
   kit: só as contas de parc_config.indica_pagadores (hoje, só o Rick). A regra de
   verdade está no banco (indica_saque_admin, crm_indica_*); esta tela é só a interface.
   CSP: nada de onclick no HTML; tudo ligado com addEventListener.
   ============================================================ */
(function () {
  "use strict";
  const ESTADO = { tipo: "todos", dias: 30, pagador: null };
  const TIPOS = [["todos", "Todos"], ["indica", "VANT Indica"], ["influenciador", "Influenciadores"], ["afiliado", "Afiliados antigos"], ["especial", "Contrato especial"]];
  const PERIODOS = [[7, "7 dias"], [30, "30 dias"], [90, "90 dias"]];
  const ROTULO_SAQUE = { solicitado: "Novo", aprovado: "Aprovado", pago: "Pago", recusado: "Recusado" };
  const ROTULO_ALERTA = {
    autoindicacao: "Autoindicação", sck_divergente: "sck diferente do dono da conta", conflito_parceiro: "Conta de outro parceiro",
    estorno_reservado: "Estorno de comissão reservada em saque", estorno_apos_saque: "Estorno depois do saque",
  };
  const dia = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
  const quando = (iso) => { if (!iso) return "—"; const d = new Date(iso); return isNaN(d) ? String(iso) : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); };

  async function rpc(ctx, nome, args) {
    const r = args ? await ctx.sb.rpc(nome, args) : await ctx.sb.rpc(nome);
    if (r.error) throw new Error(r.error.message);
    return r.data;
  }

  function kpi(rotulo, valor, cor) {
    return `<div style="background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:11px 13px"><span style="font-size:12px;color:var(--dim)">${rotulo}</span><div class="num" style="font-size:20px;font-weight:700;margin-top:3px${cor ? ";color:" + cor : ""}">${valor}</div></div>`;
  }

  function resumoHTML(r, ctx) {
    const { esc, brl } = ctx;
    const c = r.comissoes || {}, s = r.saques || {};
    const filtros = TIPOS.map(([k, n]) => `<button class="btn ${ESTADO.tipo === k ? "win" : "ghost"}" data-ind-tipo="${k}">${n}</button>`).join("")
      + `<span style="flex:1"></span>` + PERIODOS.map(([d, n]) => `<button class="btn ${ESTADO.dias === d ? "win" : "ghost"}" data-ind-dias="${d}">${n}</button>`).join("");
    const linhas = (r.por_parceiro || []).map((p) => `<tr style="border-top:1px solid var(--line)">
        <td style="padding:9px 10px">${esc(p.nome)}${p.contrato_especial ? ' <span class="pill">especial</span>' : ""}</td>
        <td style="padding:9px 6px;color:var(--dim)">${esc(p.tipo)}</td>
        <td class="num" style="padding:9px 6px;text-align:right">${p.cliques}</td><td class="num" style="padding:9px 6px;text-align:right">${p.cadastros}</td>
        <td class="num" style="padding:9px 6px;text-align:right">${p.testes}</td><td class="num" style="padding:9px 6px;text-align:right">${p.assinaturas}</td>
        <td class="num" style="padding:9px 6px;text-align:right">${brl(p.receita)}</td><td class="num" style="padding:9px 6px;text-align:right">${brl(p.comissao)}</td>
        <td class="num" style="padding:9px 6px;text-align:right;font-weight:700">${p.custo_por_assinante == null ? "—" : brl(p.custo_por_assinante)}</td>
        <td style="padding:9px 6px">${ESTADO.pagador ? `<button class="btn ghost" data-ind-especial="${esc(p.code)}" data-v="${p.contrato_especial ? "0" : "1"}">${p.contrato_especial ? "tirar especial" : "marcar especial"}</button>` : ""}</td></tr>`).join("");
    return `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 12px">${filtros}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">
        ${kpi("Novos afiliados", r.novos_afiliados)}${kpi("Afiliados que vendem", r.afiliados_com_venda)}
        ${kpi("Cadastros · testes", r.cadastros + " · " + r.testes)}${kpi("Assinaturas · conversão", r.assinaturas + (r.conversao == null ? "" : " · " + r.conversao + "%"))}
        ${kpi("Receita gerada", brl(r.receita))}${kpi("Custo por assinante", r.custo_por_assinante == null ? "—" : brl(r.custo_por_assinante))}
        ${kpi("Comissões pendentes", brl(c.pendentes), "var(--gold, #E0A43A)")}${kpi("Disponíveis · no saque", brl(c.disponiveis) + " · " + brl(c.em_processamento))}
        ${kpi("Pagas", brl(c.pagas))}${kpi("Saques abertos", (s.abertos || 0) + " · " + brl(s.valor_aberto))}
        ${kpi("Prazo médio de pagamento", s.prazo_medio_horas == null ? "—" : s.prazo_medio_horas + " h")}${kpi("Alertas abertos", r.alertas_abertos)}
      </div>
      <h3 class="sec" style="margin-top:18px">Por parceiro</h3>
      <div style="overflow-x:auto"><table style="width:100%;min-width:820px;border-collapse:collapse;font-size:13px">
        <thead><tr style="color:var(--dim);text-align:left"><th style="padding:8px 10px">Parceiro</th><th style="padding:8px 6px">Tipo</th><th style="padding:8px 6px;text-align:right">Cliques</th><th style="padding:8px 6px;text-align:right">Cadastros</th><th style="padding:8px 6px;text-align:right">Testes</th><th style="padding:8px 6px;text-align:right">Assinaturas</th><th style="padding:8px 6px;text-align:right">Receita</th><th style="padding:8px 6px;text-align:right">Comissão</th><th style="padding:8px 6px;text-align:right">Custo/assinante</th><th></th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="10" style="padding:12px;color:var(--dim)">Nada no período.</td></tr>'}</tbody></table></div>`;
  }

  function saquesHTML(lista, ctx) {
    const { esc, brl } = ctx;
    if (!lista.length) return `<div class="vazio">Nenhum pedido de saque ainda.</div>`;
    return lista.map((s) => {
      const aberto = s.status === "solicitado" || s.status === "aprovado";
      const acoes = !ESTADO.pagador || !aberto ? "" : `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
          ${s.status === "solicitado" ? `<button class="btn ghost" data-ind-acao="aprovar" data-id="${s.id}">Aprovar</button>` : ""}
          <input class="txtarea" style="max-width:230px" placeholder="ID da transação Pix" data-ind-tx="${s.id}">
          <input class="txtarea" style="max-width:230px" placeholder="Link do comprovante (opcional)" data-ind-comp="${s.id}">
          <button class="btn win" data-ind-acao="pagar" data-id="${s.id}">Registrar pagamento</button>
          <input class="txtarea" style="max-width:200px" placeholder="Motivo da recusa" data-ind-mot="${s.id}">
          <button class="btn ghost" data-ind-acao="recusar" data-id="${s.id}">Recusar</button></div>`;
      return `<div style="border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:8px;background:var(--panel)">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:baseline">
          <b>${esc(s.nome)}</b><span style="color:var(--dim);font-size:12px">${esc(s.vant_id)}</span>
          <b class="num" style="margin-left:auto">${brl(s.valor)}</b>
          <span class="pill">${ROTULO_SAQUE[s.status] || esc(s.status)}</span>
          ${s.atrasado ? '<span class="pill" style="color:var(--red,#C4321A)">fora do prazo</span>' : ""}
          ${s.revisar ? `<span class="pill" style="color:var(--red,#C4321A)">revisar: vale ${brl(s.valido)}</span>` : ""}
        </div>
        <div style="font-size:12px;color:var(--dim);margin-top:3px">Pix ${esc(s.pix_tipo)} · ${esc(s.pix)} · pedido ${quando(s.pedido_em)}${s.pago_em ? " · pago " + quando(s.pago_em) : ""}${s.transacao ? " · " + esc(s.transacao) : ""}${s.motivo ? " · " + esc(s.motivo) : ""}</div>
        ${acoes}</div>`;
    }).join("");
  }

  function alertasHTML(lista, ctx) {
    const { esc } = ctx;
    if (!lista.length) return `<div class="vazio">Nenhum alerta aberto.</div>`;
    return lista.map((a) => `<div style="font-size:13px;display:flex;gap:8px;align-items:center;padding:7px 0;border-top:1px solid var(--line)">
      <span style="flex:1">${esc(ROTULO_ALERTA[a.tipo] || a.tipo)} · ${esc(a.nome || a.code || "")}${a.cliente ? " · cliente " + esc(a.cliente) : ""} <span style="color:var(--dim)">${quando(a.em)}</span></span>
      ${ESTADO.pagador ? `<button class="btn ghost" data-ind-alerta="${a.id}">resolvido</button>` : ""}</div>`).join("");
  }

  function materiaisHTML(lista, ctx) {
    const { esc } = ctx;
    const itens = lista.map((m) => `<div style="font-size:13px;padding:7px 0;border-top:1px solid var(--line)"><b>${esc(m.titulo)}</b> · ${esc(m.tipo)}${m.ativo ? "" : " · inativo"}${m.arquivo_url ? ` · <a href="${esc(m.arquivo_url)}" target="_blank" rel="noopener">arquivo</a>` : ""}${m.texto ? `<div style="color:var(--dim)">${esc(m.texto)}</div>` : ""}
      ${ESTADO.pagador ? `<button class="btn ghost" data-ind-mat-ativo="${m.id}" data-v="${m.ativo ? "0" : "1"}">${m.ativo ? "desativar" : "ativar"}</button>` : ""}</div>`).join("");
    const form = !ESTADO.pagador ? "" : `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">
        <select class="txtarea" id="indMatTipo" style="max-width:190px"><option value="story">Banner para Stories</option><option value="whatsapp">Imagem para WhatsApp</option><option value="mensagem">Mensagem pronta</option><option value="video">Vídeo</option></select>
        <input class="txtarea" id="indMatTitulo" placeholder="Título" style="max-width:220px">
        <input class="txtarea" id="indMatUrl" placeholder="Link do arquivo (https://…)" style="max-width:280px">
        <textarea class="txtarea" id="indMatTexto" placeholder="Texto (use {link} onde entra o link do afiliado)" style="min-width:280px"></textarea>
        <button class="btn win" id="indMatSalvar">Adicionar ao kit</button></div>`;
    return (itens || '<div class="vazio">Kit vazio: os afiliados veem "a equipe está preparando os materiais".</div>') + form;
  }

  async function render(el, ctx) {
    el.innerHTML = `<div class="vazio">Carregando o VANT Indica…</div>`;
    try {
      ESTADO.pagador = !!(await rpc(ctx, "indica_eh_pagador"));
      const ate = new Date(), de = new Date(Date.now() - (ESTADO.dias - 1) * 86400000);
      const [r, saques, alertas, mats] = await Promise.all([
        rpc(ctx, "crm_indica_resumo", { p_de: dia(de), p_ate: dia(ate), p_tipo: ESTADO.tipo }),
        rpc(ctx, "crm_indica_saques"), rpc(ctx, "crm_indica_alertas"), rpc(ctx, "crm_indica_materiais"),
      ]);
      el.innerHTML = `${resumoHTML(r, ctx)}
        <h3 class="sec" style="margin-top:18px">Saques para pagar</h3>${saquesHTML(saques || [], ctx)}
        <h3 class="sec" style="margin-top:18px">Possíveis fraudes</h3>${alertasHTML(alertas || [], ctx)}
        <h3 class="sec" style="margin-top:18px">Kit de divulgação</h3>${materiaisHTML(mats || [], ctx)}
        ${ESTADO.pagador ? "" : '<p style="font-size:12px;color:var(--dim);margin-top:14px">Somente leitura: aprovar e pagar saques é só da conta do Rick.</p>'}`;
      ligar(el, ctx);
    } catch (e) {
      el.innerHTML = `<div class="vazio">Não carregou: ${ctx.esc(e.message || e)}</div>`;
    }
  }

  function ligar(el, ctx) {
    const recarregar = () => render(el, ctx);
    const feito = (msg) => { ctx.toast(msg); recarregar(); };
    const falhou = (e) => ctx.toast("Não deu: " + (e.message || e));
    el.querySelectorAll("[data-ind-tipo]").forEach((b) => b.addEventListener("click", () => { ESTADO.tipo = b.dataset.indTipo; recarregar(); }));
    el.querySelectorAll("[data-ind-dias]").forEach((b) => b.addEventListener("click", () => { ESTADO.dias = +b.dataset.indDias; recarregar(); }));
    el.querySelectorAll("[data-ind-acao]").forEach((b) => b.addEventListener("click", () => {
      const id = +b.dataset.id, acao = b.dataset.indAcao;
      const args = { p_saque: id, p_acao: acao };
      if (acao === "pagar") { args.p_transacao = (el.querySelector(`[data-ind-tx="${id}"]`) || {}).value || null; args.p_comprovante = (el.querySelector(`[data-ind-comp="${id}"]`) || {}).value || null; }
      if (acao === "recusar") args.p_motivo = (el.querySelector(`[data-ind-mot="${id}"]`) || {}).value || null;
      b.disabled = true;
      rpc(ctx, "indica_saque_admin", args).then(() => feito(acao === "pagar" ? "Pagamento registrado" : acao === "aprovar" ? "Saque aprovado" : "Saque recusado")).catch((e) => { b.disabled = false; falhou(e); });
    }));
    el.querySelectorAll("[data-ind-alerta]").forEach((b) => b.addEventListener("click", () => rpc(ctx, "crm_indica_alerta_resolver", { p_id: +b.dataset.indAlerta }).then(() => feito("Alerta resolvido")).catch(falhou)));
    el.querySelectorAll("[data-ind-especial]").forEach((b) => b.addEventListener("click", () => rpc(ctx, "crm_parceiro_especial", { p_code: b.dataset.indEspecial, p_especial: b.dataset.v === "1" }).then(() => feito("Parceiro atualizado")).catch(falhou)));
    el.querySelectorAll("[data-ind-mat-ativo]").forEach((b) => b.addEventListener("click", async () => {
      const m = ((await rpc(ctx, "crm_indica_materiais")) || []).find((x) => x.id === +b.dataset.indMatAtivo);
      if (!m) return;
      rpc(ctx, "crm_indica_material_salvar", { p_id: m.id, p_tipo: m.tipo, p_titulo: m.titulo, p_texto: m.texto, p_arquivo_url: m.arquivo_url, p_ativo: b.dataset.v === "1", p_ordem: m.ordem })
        .then(() => feito("Kit atualizado")).catch(falhou);
    }));
    const salvar = el.querySelector("#indMatSalvar");
    if (salvar) salvar.addEventListener("click", () => rpc(ctx, "crm_indica_material_salvar", {
      p_id: null, p_tipo: el.querySelector("#indMatTipo").value, p_titulo: el.querySelector("#indMatTitulo").value,
      p_texto: el.querySelector("#indMatTexto").value || null, p_arquivo_url: el.querySelector("#indMatUrl").value || null, p_ativo: true, p_ordem: 0,
    }).then(() => feito("Material adicionado")).catch(falhou));
  }

  window.CRMIndica = { render };
})();
