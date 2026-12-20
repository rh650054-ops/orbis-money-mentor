/* ============================================================
   CRM da Vant — Admin · Assinaturas (16/12/2026, Rick: "deixe mais visível essa questão de
   inadimplência no CRM" → "só na seção admin")
   How many subscriptions exist today counting who still has to pay, how many are about to
   be due, how many left in 30 days, and who in "Encerrou e não renovou" was never called.
   RPC: admin_assinaturas_resumo (read only, admin checked in the database).
   16/12, same day: "faltou incluir lá quantas assinaturas pagaram já" → the month bar: who
   already paid this month, who is still due this month, who is late, who is only due later.
   The only write here is the "Dividir" button, and it reuses crm_distribuir (the same RPC
   the person panel calls): it sets the owner of cards that have none. No card is created,
   no stage changes, nobody who already has an owner is touched.
   ============================================================ */
(function () {
  "use strict";
  if (!window.CRMAdmin) return;
  const U = window.CRMAdmin.util;
  const esc = U.esc;
  const MOSTRA = 10;      // rows shown before "Mostrar todos"
  let TUDO = false;

  // <puras> — no DOM, no network: src/test/crm-admin-assinaturas.test.ts runs this block as it is
  const pct = (parte, todo) => (Number(todo) > 0 ? Math.round(((Number(parte) || 0) / Number(todo)) * 100) : null);
  /** 21/12/2026 or 2026-12-21T… → "21/12" on the Brasília clock. */
  const diaMes = (v) => {
    if (!v) return "—";
    const s = String(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.slice(8, 10) + "/" + s.slice(5, 7);
    const d = new Date(s);
    return isNaN(d) ? "—" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
  };
  /** Whole days since the due date (negative = still has access). */
  const diasFora = (venceu, agora) => {
    const d = venceu ? new Date(venceu) : null;
    return !d || isNaN(d) ? null : Math.floor((agora - d) / 864e5);
  };
  /** [pill class, text] of one row of the list. */
  const rotulo = (r, agora) => {
    if (r.situacao === "aguardando") return ["warn", "Aguardando pagamento"];
    const d = diasFora(r.venceu, agora);
    if (d === null) return ["bad", "Saiu"];
    if (d < 0) return ["warn", "Cancelou · acesso até " + diaMes(r.venceu)];
    return ["bad", d === 0 ? "Saiu hoje" : d === 1 ? "Saiu há 1 dia" : "Saiu há " + d + " dias"];
  };
  /** One card for each closer, in turns, in the order of the list. Cards with an owner stay out. */
  const repartir = (lista, closers) => {
    const quem = (closers || []).filter((c) => c && c.user_id);
    if (!quem.length) return [];
    return (lista || []).filter((r) => r && r.cartao && !r.responsavel)
      .map((r, i) => ({ cartao: r.cartao, para: quem[i % quem.length].user_id }));
  };
  const porCloser = (passos, closers) => (closers || []).map((c) =>
    ({ nome: c.nome || "closer", n: passos.filter((p) => p.para === c.user_id).length }));
  const nomes = (closers) => {
    const n = (closers || []).map((c) => c.nome || "closer");
    return n.length <= 1 ? n.join("") : n.slice(0, -1).join(", ") + " e " + n[n.length - 1];
  };
  /** Only a phone WhatsApp can open (DDD + number, with or without 55). */
  const telefoneOk = (tel) => { const d = String(tel || "").replace(/\D/g, ""); return d.length >= 10 && d.length <= 13; };
  /** "dezembro" of the moment the numbers were read, on the Brasília clock. */
  const mesDe = (em) => {
    const d = new Date(em || Date.now());
    return isNaN(d) ? "este mês" : d.toLocaleDateString("pt-BR", { month: "long", timeZone: "America/Sao_Paulo" });
  };
  /** The month in four groups that add up to the total. null while the database has no month numbers. */
  const gruposDoMes = (d) => {
    if (!d || d.mes_pagaram == null) return null;
    const q = (v) => Math.max(0, Number(v) || 0);
    const mes = mesDe(d.em);
    const g = [
      { id: "pagou", n: q(d.mes_pagaram), cor: "#19C99A", texto: "já pagaram" },
      { id: "a_vencer", n: q(d.mes_a_vencer), cor: "rgba(255,255,255,.42)", texto: "ainda vencem em " + mes },
      { id: "aguardando", n: q(d.aguardando), cor: "#FF8A6B", texto: "aguardando pagamento" },
      { id: "depois", n: q(d.mes_depois), cor: "rgba(255,255,255,.16)", texto: "só vencem depois" },
    ];
    const soma = g.reduce((t, x) => t + x.n, 0);
    return { mes, soma, grupos: g.map((x) => ({ ...x, pct: soma ? (x.n / soma) * 100 : 0 })) };
  };
  // </puras>

  const n = (v) => Number(v) || 0;
  // on a phone the table scrolls sideways: the WhatsApp column stays in sight
  const FIXA = "position:sticky;right:0;background:var(--panel)";
  const haDias = (q) => (q === 0 ? "hoje" : q === 1 ? "há 1 dia" : "há " + q + " dias");
  const ICONE = `<svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2.5 18.5 17h-17L10 2.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v3.6M10 14v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;

  function mesHTML(d) {
    const m = gruposDoMes(d);
    if (!m) return "";   // the page can be newer than the database for a moment: no bar, nothing breaks
    const pagou = n(d.mes_pagaram), novas = n(d.mes_pagaram_novas);
    const titulo = m.mes.charAt(0).toUpperCase() + m.mes.slice(1);
    return `<div style="margin-top:14px;padding-top:13px;border-top:1px solid rgba(255,255,255,.12)" data-ass-mes>
      <div class="lbl">${esc(titulo)} · quem já pagou</div>
      <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-top:3px">
        <span class="num" style="font-size:24px;font-weight:700;letter-spacing:-.03em">${pagou}</span>
        <span class="sub num" style="margin:0">de ${m.soma} assinaturas já pagaram em ${esc(m.mes)} · ${pagou - novas} ${pagou - novas === 1 ? "renovação" : "renovações"} e ${novas} ${novas === 1 ? "nova" : "novas"} · ${esc(U.brl(d.mes_recebido))} recebidos no mês</span>
      </div>
      <div style="display:flex;height:9px;border-radius:99px;overflow:hidden;margin-top:10px;background:rgba(255,255,255,.08)" role="img" aria-label="${esc(m.grupos.map((x) => x.n + " " + x.texto).join(", "))}">
        ${m.grupos.filter((x) => x.n > 0).map((x) => `<span style="width:${x.pct.toFixed(2)}%;background:${x.cor}"></span>`).join("")}
      </div>
      <div style="display:flex;gap:6px 16px;flex-wrap:wrap;margin-top:9px;font-size:11.5px;color:rgba(255,255,255,.72)">
        ${m.grupos.map((x) => `<span data-ass-grupo="${x.id}"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${x.cor};margin-right:6px"></i><b class="num" style="color:#fff">${x.n}</b> ${esc(x.texto)}</span>`).join("")}
      </div>
    </div>`;
  }

  function numeros(d) {
    const cancel = pct(d.sairam_30d, d.base_30d);
    const apple = n(d.apple_producao) ? ` · + ${n(d.apple_producao)} pela App Store` : "";
    return `<div class="grana" style="padding-bottom:14px">
      <div class="lbl">Assinaturas da Vant · hoje</div>
      <div class="big num">${n(d.total)}</div>
      <div class="sub num">${n(d.em_dia)} em dia · ${n(d.aguardando)} aguardando pagamento${apple} · ${esc(U.brl(d.recebido_30d))} recebidos nos últimos 30 dias (${n(d.pagamentos_30d)} pagamentos)</div>
      ${mesHTML(d)}
      <div class="gline">
        <div class="gcell"><div class="k">Vencem em 7 dias</div><div class="v num">${n(d.vencem_7d)}</div><div class="n num">${n(d.vencem_15d)} em 15 dias</div></div>
        <div class="gcell perda"><div class="k">Saíram em 30 dias</div><div class="v num">${n(d.sairam_30d)}</div><div class="n num">de ${n(d.base_30d)} que estavam ativas</div></div>
        <div class="gcell perda"><div class="k">Cancelamento em 30 dias</div><div class="v num">${cancel === null ? "—" : cancel + "%"}</div><div class="n num">${cancel === null ? "sem base ainda" : (100 - cancel) + "% ficaram"}</div></div>
        <div class="gcell"><div class="k">Entraram em 30 dias</div><div class="v num">${n(d.entraram_30d)}</div><div class="n num">${n(d.entraram_ativas)} seguem ativas</div></div>
      </div>
      <p style="margin:12px 0 0;font-size:10.5px;line-height:1.5;color:rgba(255,255,255,.45)">Conta quem tem acesso pago no app, incluindo quem está em atraso. Em Clientes, “Assinantes agora (Hotmart)” conta só o que a Hotmart marca como ativo, por isso os dois números podem diferir um pouco. Lido às ${esc(new Date(d.em || Date.now()).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }))}.</p>
    </div>`;
  }

  function aviso(d, lista, closers) {
    const total = n(d.nunca_chamados);
    if (!total) {
      return `<div class="box pad" style="margin-top:14px;font-size:13px">
        <b>Ninguém esquecido.</b> As ${n(d.abertos)} fichas abertas da esteira <b>Encerrou e não renovou</b> já foram chamadas pelo menos uma vez.
        <div style="margin-top:9px"><button class="btn ghost" data-ass-esteira>Abrir a esteira</button></div></div>`;
    }
    const semDono = repartir(lista, closers).length;
    const ultima = d.ultima_acao
      ? `A última ação nessa esteira foi em ${esc(diaMes(d.ultima_acao))} (${haDias(Math.max(0, diasFora(d.ultima_acao, Date.now())))}).`
      : "Ninguém marcou nenhuma ação nessa esteira ainda.";
    const dividir = semDono && closers.length
      ? `<button class="btn go" data-ass-dividir>Dividir ${semDono === 1 ? "a ficha sem dono" : "as " + semDono + " sem dono"} entre ${esc(nomes(closers))}</button>`
      : "";
    return `<div class="alerta">
      <span class="ic">${ICONE}</span>
      <div style="min-width:0"><h3>${total} ${total === 1 ? "pessoa nunca foi chamada" : "pessoas nunca foram chamadas"}</h3>
      <p>Estão na esteira <b>Encerrou e não renovou</b>: ${n(d.nunca_sairam)} ${n(d.nunca_sairam) === 1 ? "saiu" : "saíram"} e ${n(d.nunca_aguardando)} ${n(d.nunca_aguardando) === 1 ? "está" : "estão"} com o pagamento atrasado. ${ultima}</p>
      ${!closers.length ? `<p style="margin-top:6px;font-size:12px">Nenhum closer ativo na equipe para dividir.</p>` : ""}
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${dividir}<button class="btn ghost" data-ass-esteira>Abrir a esteira</button></div></div>
    </div>`;
  }

  // 20/12/2026 (Rick): the name opens the lead card, where the seller's results are (months, days, hours)
  const NOME = "font:inherit;font-weight:700;color:inherit;background:none;border:0;padding:0;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px";
  function abrirFicha(botao) {
    if (typeof window.abrirFichaDoCartao !== "function") return;
    window.abrirFichaDoCartao(Number(botao.dataset.assFicha), botao.dataset.assNome || "");
  }

  function linha(r, agora) {
    const [classe, texto] = rotulo(r, agora);
    const zap = telefoneOk(r.whatsapp) ? U.zapLink(r.whatsapp) : null;
    return `<tr>
      <td><button data-ass-ficha="${Number(r.cartao) || 0}" data-ass-nome="${esc(r.nome || "")}" title="Abrir a ficha com os resultados dele" style="${NOME}">${esc(r.nome || "(sem nome)")}</button></td>
      <td><span class="pill ${classe}">${esc(texto)}</span></td>
      <td class="num">${esc(diaMes(r.venceu))}</td>
      <td class="num">${r.ultima_venda ? esc(diaMes(r.ultima_venda)) : `<span style="color:var(--faint)">nunca</span>`}</td>
      <td>${r.responsavel ? esc(r.responsavel_nome || "com dono") : `<span style="color:var(--bad)">sem dono</span>`}</td>
      <td class="n" style="${FIXA}">${zap
        ? `<a class="btn win" href="${esc(zap)}" target="_blank" rel="noopener" style="padding:6px 11px;font-size:12px;display:inline-block;text-decoration:none">WhatsApp</a>`
        : `<span style="font-size:11.5px;color:var(--faint)">${r.whatsapp ? "telefone inválido" : "sem telefone"}</span>`}</td>
    </tr>`;
  }

  function tabela(lista) {
    if (!lista.length) return "";
    const agora = Date.now();
    const mostra = TUDO ? lista : lista.slice(0, MOSTRA);
    return `<h2 class="sec" style="margin-top:18px">Chamar primeiro</h2>
      <div class="box pad">
        <div style="overflow-x:auto"><table class="tabela" style="min-width:640px">
          <tr><th>Nome</th><th>Situação</th><th>Vencimento</th><th>Última venda no app</th><th>Quem cuida</th><th class="n" style="${FIXA}"></th></tr>
          ${mostra.map((r) => linha(r, agora)).join("")}
        </table></div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px;font-size:11px;color:var(--faint)">
          <span>Mostrando ${mostra.length} de ${lista.length} · do vencimento mais recente para o mais antigo</span>
          ${lista.length > MOSTRA ? `<button class="btn ghost" data-ass-tudo style="padding:5px 10px;font-size:11.5px">${TUDO ? "Mostrar menos" : "Mostrar todos"}</button>` : ""}
        </div>
      </div>`;
  }

  /** Esteiras tab, scrolled to "Encerrou e não renovou" (the tab button already redraws everything). */
  function abrirEsteira() {
    const tab = document.querySelector('[data-tab="esteiras"]');
    if (!tab) return;
    tab.click();
    setTimeout(() => {
      const col = document.querySelector('#p-esteiras [data-drop^="perdido/"]');
      const caixa = col && col.closest(".box");
      if (caixa) caixa.scrollIntoView({ block: "start" });
    }, 60);
  }

  async function dividir(botao, lista, closers) {
    const passos = repartir(lista, closers);
    if (!passos.length) return;
    const cada = porCloser(passos, closers).map((x) => `${x.nome}: ${x.n}`).join("\n");
    if (!U.confirmar(`Dividir ${passos.length} ${passos.length === 1 ? "ficha" : "fichas"} sem dono?\n\n${cada}\n\nNa esteira "Encerrou e não renovou", cada ficha passa a aparecer só para o closer dela. Quem já tem dono não muda, e nenhuma ficha troca de coluna.`)) return;
    botao.disabled = true;
    let feitos = 0, erro = null;
    for (const p of passos) {
      botao.textContent = `Dividindo… ${feitos} de ${passos.length}`;
      const r = await U.rpc("crm_distribuir", { p_cartao: p.cartao, p_para: p.para });
      if (r.error) { erro = r.error; break; }
      feitos++;
    }
    if (erro) U.aviso(`Parou em ${feitos} de ${passos.length}: ${erro}`, true);
    else U.aviso(`${feitos} ${feitos === 1 ? "ficha dividida" : "fichas divididas"}`);
    // the Esteiras tab keeps its own copy of the cards: reload it so the owners show there too
    const atualizar = document.getElementById("btAtualizar");
    if (feitos && atualizar) atualizar.click();
    window.CRMAdmin.recarregar();
  }

  function erroHTML(erro) {
    const falta = /admin_assinaturas_resumo|schema cache|could not find/i.test(String(erro || ""));
    return `<div class="box pad" style="border-color:var(--warn);background:var(--warn-s);font-size:13px;line-height:1.5">
      <b>${falta ? "Esta seção ainda não foi ligada no banco." : "Não foi possível carregar as assinaturas."}</b><br>
      ${falta ? "Falta aplicar a migration <b>20261216100000_admin_assinaturas_resumo</b> (só leitura). O resto do CRM segue igual."
              : esc(erro || "Sem resposta do banco.")}</div>`;
  }

  function desenhar(el, d) {
    const lista = Array.isArray(d.lista) ? d.lista : [];
    const closers = Array.isArray(d.closers) ? d.closers : [];
    el.innerHTML = numeros(d) + aviso(d, lista, closers) + tabela(lista);
    el.querySelectorAll("[data-ass-esteira]").forEach((b) => b.addEventListener("click", abrirEsteira));
    el.querySelectorAll("[data-ass-ficha]").forEach((b) => b.addEventListener("click", () => abrirFicha(b)));
    const bd = el.querySelector("[data-ass-dividir]");
    if (bd) bd.addEventListener("click", () => { void dividir(bd, lista, closers); });
    const bt = el.querySelector("[data-ass-tudo]");
    if (bt) bt.addEventListener("click", () => { TUDO = !TUDO; desenhar(el, d); });
  }

  async function render(el) {
    const { data: d, error } = await U.rpc("admin_assinaturas_resumo");
    if (error || !d) { el.innerHTML = erroHTML(error); return; }
    desenhar(el, d);
  }

  window.CRMAdmin.secao("assinaturas", { titulo: "Assinaturas", ordem: 12, render });
})();
