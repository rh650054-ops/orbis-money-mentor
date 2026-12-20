/* CRM da Vant — todo o JavaScript fica aqui, fora do HTML, porque a política de segurança
   do site (CSP) proíbe script embutido na página. Este arquivo é servido pelo próprio domínio. */

/* ===== 0. BOOT: roda antes de tudo. Se o CRM travar carregando, avisa em vez de ficar mudo. ===== */
/* roda antes do CRM em si: se o botão continuar "Carregando…" depois de 15s,
   o arquivo principal não chegou (internet, bloqueio ou CDN fora) — avisa em vez de ficar mudo */
window.__crmPronto=false;
document.getElementById("btEntrar").addEventListener("click",function(){
  if(!window.__crmPronto){var e=document.getElementById("erroLogin");e.className="andamento";
    e.textContent="Ainda carregando o CRM… espera uns segundos e clica de novo.";}
});
setTimeout(function(){
  if(window.__crmPronto) return;
  var e=document.getElementById("erroLogin"); e.className="";
  e.textContent="O CRM não terminou de carregar (15s). Verifique a internet e recarregue a página (Ctrl+Shift+R). Se persistir, avise o Rick — pode ser o servidor de scripts fora do ar.";
  document.getElementById("btEntrar").textContent="Recarregar";
  document.getElementById("btEntrar").disabled=false;
  document.getElementById("btEntrar").onclick=function(){location.reload();};
},15000);

/* ===== 1. O CRM ===== */
(async () => {
/* biblioteca do Supabase vem do jsdelivr (único CDN liberado na CSP do site). Se falhar, avisa. */
let createClient;
try { ({ createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")); }
catch (e1) {
  const el=document.getElementById("erroLogin"); el.className="";
  el.textContent="Não consegui baixar a biblioteca de login (cdn.jsdelivr.net bloqueado ou fora do ar). Recarregue ou tente outra rede.";
  throw e1;
}
const sb = createClient("https://qbcsjsdwjjpybvzbxszi.supabase.co",
                        "sb_publishable_QHFeQuWwHWFOl_0dIbiB4A_6QQCmPyy");
/* =========================================================
   DADOS REAIS — lidos ao vivo do banco (RPCs do CRM).
   Nada aqui e fixo: tudo chega de crm_faturamento, crm_funil,
   crm_hotmart_lista e crm_parceiros. Exige login de admin.
   ========================================================= */
/* metas do dia: o padrão é 10 contatos e 1 venda; o dono muda em Métricas (fica no banco, crm_ajustes) */
let META={contatos:10, vendas:1};
let AJUSTES={}, PERIODO=null, PER_DE=null, PER_ATE=null, PER_PRESET="30";
let GRANA={total:0,pagamentos:0,ticket:0,desde:"—",d7:0,d7Pag:0,mes:0,
  naoPagas:0,naoPagasQtd:0,atraso:0,atrasoQtd:0,encerradas:0,encerradasQtd:0,
  recorrente:0,recorrenteQtd:0,renovMes:0,renovMesValor:0,novasMes:0,dias:[]};
let QTD={}, F=[], FICHAS=[], PARCEIROS=[], HOT=[], CONV={}, REL=[], AFIL=[], VENDAS=null;
const mesAtual=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");};
/* Meta da lista "Trial que não assinou" (Rick, 16/11): leads chamados por dia, por closer (crm_resgate_metas). */
let META_RESGATE=null;
let MES_AFIL=mesAtual(), AFIL_CFG={pct_primeira:15,pct_recorrente:10}, PKIT=[];
/* EQUIPE (22/10/2026, Rick): cada um vê as esteiras dele. Rayanne: trial + pagantes.
   Paulo e Yan (closers): upgrade, encerrou/não renovou e base; no Upgrade cada um vê só as fichas dele.
   Ficha passada pra alguém (ex.: trial do 3º dia → closer) aparece pra essa pessoa. Esteiras vazias = vê tudo. */
let EQUIPE=[], EU=null, MEU={esteiras:[],closer:false};
const donoDe=x=>EQUIPE.find(p=>p.user_id===x?.resp)||null;
const minhaVisao=()=>(MEU.esteiras||[]).length>0;
function visivelPraMim(x){
  if(!minhaVisao()) return true;
  if(x.resp && x.resp===EU) return true;
  if(!MEU.esteiras.includes(x.e)) return false;
  if(x.resp && x.resp!==EU) return false;   // ficha com responsável só aparece pra ele (Rick, 23/10) — antes valia só no Upgrade
  return true;
}
/* DONO DA FICHA À VISTA (Rick, 27/10/2026 — "como admin preciso ver quem é lead do Yan, do Paulo,
   da Rayane, em qualquer fila"). Antes o nome ia no fim da linha miúda. Agora cada ficha tem uma
   etiqueta colorida com o dono, e no topo das esteiras dá pra filtrar por pessoa (fica lembrado
   no aparelho). Só pra quem vê tudo (admin); quem tem esteiras próprias continua vendo só as dele. */
const CORES_DONO=["#7FD3FF","#B48CFF","#FF8FB1","#3DD68C","#FFB45E","#F5D76E"];
const corDono=p=>{const i=EQUIPE.findIndex(q=>q.user_id===p?.user_id);return i<0?"#8a8378":CORES_DONO[i%CORES_DONO.length];};
let FILTRO_DONO=(()=>{try{return localStorage.getItem("crm_filtro_dono")||"todos";}catch(_){return "todos";}})();
const passaDono=x=>minhaVisao()||FILTRO_DONO==="todos"||(FILTRO_DONO==="sem"?!donoDe(x):x.resp===FILTRO_DONO);
function etiquetaDono(x){
  if(minhaVisao()) return "";
  const d=donoDe(x);
  if(!d) return `<span class="dono sem">sem dono</span>`;
  const c=corDono(d);
  return `<span class="dono" style="color:color-mix(in srgb,${c} 72%,var(--ink));border-color:${c}88;background:${c}24">${esc(d.nome.split(" ")[0])}</span>`;
}
function filtroDonos(){
  if(minhaVisao()||!EQUIPE.length) return "";
  const vis=FICHAS.filter(x=>esteiraVisivel(x.e)&&!escondida(x));
  const n=fn=>vis.filter(fn).length;
  const ops=[["todos","Todos",vis.length,"var(--ink)"],
    ...EQUIPE.filter(p=>n(x=>x.resp===p.user_id)>0||p.closer||(p.esteiras||[]).length).map(p=>[p.user_id,p.nome.split(" ")[0],n(x=>x.resp===p.user_id),corDono(p)]),
    ["sem","Sem dono",n(x=>!donoDe(x)),"#8a8378"]];
  return `<div class="filtro-dono"><span class="lbl">Fichas de</span>${ops.map(([id,nome,q,c])=>`<button class="fd${FILTRO_DONO===id?" on":""}" data-filtro-dono="${esc(id)}" style="--c:${c}"><i style="background:${c}"></i>${esc(nome)} <b class="num">${q}</b></button>`).join("")}</div>`;
}
const esteiraVisivel=k=>!minhaVisao()||MEU.esteiras.includes(k)||FICHAS.some(x=>x.e===k);
async function carregarEquipe(){
  const r=await chamar("crm_equipe_lista");
  EQUIPE=(r&&r.equipe)||[]; EU=(r&&r.eu)||null;
  const eu=EQUIPE.find(p=>p.user_id===EU);
  MEU={esteiras:(eu&&eu.esteiras)||[], closer:!!(eu&&eu.closer)};
}
let PAPEL="comercial";   // "admin" = dono; "comercial" = opera o CRM
const ehDono=()=>PAPEL==="admin";
/* FUNIL HISTORICO — medido no banco em 22/09/2026 (contas, aberturas, vendas registradas).
   Sao numeros de historia acumulada, nao de hoje; por isso ficam fixos ate virarem RPC. */
/* NUM = números vivos do funil, lidos de crm_numeros() a cada abertura */
let NUM={leads_total:0,leads_sem_conta:0,leads_com_conta:0,contas:0,abriram:0,venderam:0,assinaram:0,pagando:0};
let BASES={base:0,abriram:0,venderam:0,assinaram:0,trial:0,pagante:0,atraso:0,parou:0,frio:0};
const TRIAL_HIST={total:363,semContato:298,comContato:65,fechou:17,fechouSem:14,fechouCom:3};
const FECHOU={jun:28,jul:19,ago:40,set:21,total:108,comYan:33,sozinhas:75,pct:30.6};
const TEMPOS={ate1oContato:182.8,mediana:185.7,entreFollowups:0.2};
const LP={get total(){return NUM.leads_total}, get semConta(){return NUM.leads_sem_conta}, get comConta(){return NUM.leads_com_conta}};
const RITMO=[["26/08",6],["01/09",12],["05/09",4],["07/09",3],["09/09",10],["10/09",48],
             ["12/09",34],["13/09",23],["15/09",63],["16/09",0],["17/09",0],["18/09",0],
             ["19/09",0],["20/09",0],["21/09",0],["22/09",0]];
const FOCO=[{d:"26/08",ini:"13:34",fim:"15:23",min:109,tar:6,fic:3},
 {d:"01/09",ini:"14:36",fim:"14:55",min:19,tar:12,fic:11},
 {d:"05/09",ini:"11:47",fim:"11:53",min:7,tar:4,fic:4},
 {d:"07/09",ini:"11:12",fim:"17:47",min:395,tar:3,fic:2},
 {d:"09/09",ini:"14:01",fim:"14:07",min:6,tar:10,fic:7},
 {d:"10/09",ini:"10:45",fim:"16:00",min:315,tar:48,fic:36},
 {d:"12/09",ini:"11:19",fim:"11:41",min:22,tar:34,fic:17},
 {d:"13/09",ini:"13:13",fim:"13:26",min:13,tar:23,fic:8},
 {d:"15/09",ini:"16:26",fim:"20:29",min:243,tar:63,fic:25}];

/* mapa pipeline do banco -> esteira desta tela */
const DE_PIPE={trial:"trial", relacionamento:"pagante", inadimplente:"perdido", parceiro:"base", upgrade_pro:"upgrade", resgate_trial:"resgate"};
const DE_ETAPA={
 trial:{lp:"lp",dia1:"dia1",dia2:"dia2",dia3:"dia3",fechamento:"dia3",fechou:"assinou",nao_renovou:"acabou"},
 relacionamento:{inicio_mes:"novo",meio_mes:"meio",fim_mes:"meio",renovacao:"renova"},
 inadimplente:{novo:"saiu",contato1:"motivo",negociando:"oferta",fechamento:"voltou"},
 parceiro:{novo:"frio",contatado:"acordou",respondeu:"usou",virou_teste:"virou"},
 upgrade_pro:{dia1:"dia1",dia2:"dia2",dia3:"dia3",ligar:"ligar",renovou:"renovou",nao_renovou:"nao_renovou",duvida:"duvida"},
 resgate_trial:{dia1:"dia1",dia2:"dia2",dia3:"dia3",ligar:"ligar",assinou:"assinou",nao_assinou:"nao_assinou",duvida:"duvida"}};
/* Esteira de UPGRADE PRO (12/10): coluna movida de verdade no banco (crm_mover),
   então "dias nessa coluna" é real. Fez upgrade = ganho, não fez = perdido. */
const UPGRADE_STATUS={renovou:"ganho",nao_renovou:"perdido"};
/* Esteiras cuja coluna mora no banco (crm_mover) e que não trocam com as outras:
   Upgrade Pro (12/10) e Trial que não assinou (16/11). status = coluna final → ganho/perdido. */
const MOVIDAS={upgrade:{status:UPGRADE_STATUS,fim:["renovou","nao_renovou"]},
               resgate:{status:{assinou:"ganho",nao_assinou:"perdido"},fim:["assinou","nao_assinou"]}};
const ehMovida=k=>Object.prototype.hasOwnProperty.call(MOVIDAS,k);

const E={
 trial:{nome:"Trial de 3 dias",cor:"c1",
  desc:"Começa no lead da landing page. Boas-vindas só abre quando a pessoa cria conta na Vant — o dia seguinte só abre quando a atividade do dia é feita.",
  cols:[["lp","Lead da LP · sem conta"],["dia1","Dia 1 · Boas-vindas"],["dia2","Dia 2 · Ensinar"],["dia3","Dia 3 · Decidir"],["assinou","Assinou"],["acabou","Acabou"]],
  ativ:{
   lp:[
    {t:"Chamar e perguntar se travou no cadastro",m:"Oi {p}, tudo bem? Aqui é {eu} da Vant.\n\nVocê deixou seu contato pra conhecer o app mas não chegou a criar a conta. Travou em alguma parte?\n\nSe quiser eu te mando o link direto e te acompanho no primeiro dia."},
    {t:"Mandar o link de criar conta",m:"Segue o link pra criar sua conta: [link]\n\nLeva menos de um minuto. Assim que criar me avisa aqui que eu já te mostro por onde começar."},
    {t:"Anotar o motivo se não criar",nota:"Se ele não criar conta, escreva o porquê. O motivo de quem não entra é o dado mais valioso que a gente não tem."}],
   dia1:[
    {t:"Mandar boas-vindas no WhatsApp",m:"Fala {p}, bem-vindo à Vant!\n\nSou {eu}, vou te acompanhar nesses 3 dias de teste.\n\nQualquer dúvida é só chamar aqui, respondo rápido."},
    {t:"Perguntar o que ele vende e onde",m:"Me conta uma coisa: o que você vende e onde você costuma vender?\n\nAssim já te mostro a parte do app que mais vai te ajudar no seu corre."},
    {t:"Confirmar que registrou a primeira venda",m:"{p}, conseguiu registrar sua primeira venda no app?\n\nÉ o passo que faz tudo destravar — depois dela a Vant já começa a te mostrar número."}],
   dia2:[
    {t:"Perguntar como foi o primeiro dia",m:"E aí {p}, como foi o primeiro dia usando a Vant?\n\nDeu pra registrar as vendas direitinho ou travou em alguma parte?"},
    {t:"Ensinar o DEFCON 4",m:"Quero te mostrar a função que quase ninguém acha sozinho: o DEFCON 4.\n\nEle divide seu dia em blocos de 1 hora, com meta em cada bloco e 5 minutos de descanso entre eles.\n\nQuem usa dois dias seguidos não larga mais. Quer que eu te mostre como liga?"},
    {t:"Anotar a objeção principal",nota:"Escreva com as palavras dele o que está travando: preço, tempo, não entendeu o app, achou que não precisa."}],
   dia3:[
    {t:"Avisar que o teste acaba hoje",m:"{p}, hoje é o último dia do seu teste grátis!\n\nNão quero que acabe e você nem perceba — por isso tô passando aqui."},
    {t:"Mostrar o resultado dos 3 dias",m:"Dá uma olhada no seu relatório antes de decidir: tudo que você registrou nesses 3 dias tá lá.\n\nVocê já consegue ver quanto vendeu, quanto lucrou e qual foi sua melhor hora do dia."},
    {t:"Mandar o link de assinatura",m:"Se fizer sentido continuar, é R$ 29,90 por mês — menos de duas vendas suas.\n\nSegue o link: [link da assinatura]\n\nQualquer dúvida me chama antes de decidir."}],
   assinou:[
    {t:"Confirmar que o pagamento passou",m:"{p}, confirmado aqui! Seja muito bem-vindo de verdade.\n\nSeu acesso já tá liberado e eu continuo por aqui."},
    {t:"Combinar a meta do primeiro mês",m:"Vamos combinar uma coisa: qual a meta de faturamento que você quer bater esse mês?\n\nEu anoto aqui e te cobro — de forma leve, mas cobro."}],
   acabou:[
    {t:"Registrar o motivo de não ter fechado",nota:"OBRIGATÓRIO. Sem o motivo escrito aqui, a ficha fica marcada como 'não houve contato' nas métricas."},
    {t:"Última tentativa de resgate",m:"Oi {p}, aqui é {eu} da Vant.\n\nSeu teste encerrou e eu queria só entender: o que faltou pra fazer sentido pra você?\n\nSe foi só falta de tempo pra testar direito, eu libero mais 3 dias — e dessa vez eu te acompanho de perto."}]}},

 pagante:{nome:"Já pagantes",cor:"c2",
  desc:"Entra sozinho quando a ficha do Trial cai em Assinou. O trabalho aqui é não deixar a renovação chegar de surpresa.",
  cols:[["novo","Primeiro mês"],["meio","Meio do ciclo"],["renova","Renova em 7 dias"],["renovou","Renovou"]],
  ativ:{
   novo:[
    {t:"Confirmar que está usando todo dia",m:"Opa {p}, tudo certo?\n\nTô de olho aqui e queria saber: tá conseguindo usar a Vant todo dia ou alguns dias escapam?"},
    {t:"Mostrar uma função que ele não abriu",m:"Vi que você ainda não mexeu em uma parte do app que ia te ajudar bastante.\n\nPosso te mandar um print rápido de como usar?"}],
   meio:[
    {t:"Mandar o resultado do mês dele",m:"{p}, metade do mês já foi. Olha só o que você registrou até agora na Vant.\n\nTá no caminho da sua meta ou precisa acelerar na segunda quinzena?"},
    {t:"Elogiar um número real dele",m:"Cara, reparei que você manteve a constância esse mês. Isso é o que separa quem cresce de quem só trabalha.\n\nParabéns de verdade."}],
   renova:[
    {t:"Avisar que a renovação está chegando",m:"Opa {p}, tudo certo?\n\nSua renovação da Vant é dia {renova}. Só tô avisando pra não te pegar de surpresa."},
    {t:"Confirmar que o cartão vai passar",m:"Dá uma conferida se o cartão tá em dia, beleza? Assim não trava seu acesso no meio do corre.\n\nQualquer coisa me chama que eu resolvo por aqui."}],
   renovou:[
    {t:"Agradecer e plantar a meta do mês novo",m:"{p}, renovação confirmada! Obrigado pela confiança.\n\nMês novo, meta nova: quanto você quer bater dessa vez?"}]}},

 perdido:{nome:"Encerrou e não renovou",cor:"c3",
  desc:"Já pagou e parou. É a base mais barata de trazer de volta — essa pessoa já conhece o produto.",
  cols:[["saiu","Acabou de sair"],["motivo","Motivo descoberto"],["oferta","Oferta feita"],["voltou","Voltou"]],
  ativ:{
   saiu:[
    {t:"Perguntar por que parou — sem vender nada",m:"Opa {p}, tudo bem?\n\nVi que sua assinatura da Vant encerrou. Não tô aqui pra te vender nada, juro.\n\nSó queria entender o que faltou. Foi preço, foi o app, ou foi corrido demais pra usar?"},
    {t:"Anotar o motivo real",nota:"Escreva o motivo como ele falou. Esse campo vira a métrica de por que a gente perde gente."}],
   motivo:[
    {t:"Responder a objeção com o número dele",m:"{p}, entendi o que você falou.\n\nSó pra você ter em mente: no tempo que usou, você registrou suas vendas aqui e dava pra ver exatamente onde entrava e saía o dinheiro. É isso que some quando o app fecha."},
    {t:"Oferecer o caminho de volta",m:"Se quiser voltar, eu reativo sua conta com o histórico todo — nada foi apagado.\n\nQuer que eu reative?"}],
   oferta:[{t:"Cobrar a decisão em 48h",m:"{p}, só pra fechar: quer que eu reative ou prefere que eu encerre de vez aqui?\n\nQualquer resposta tá ótima, só não quero te deixar no limbo."}],
   voltou:[{t:"Confirmar que o pagamento passou",m:"Confirmado, {p}! Bem-vindo de volta.\n\nSeu histórico tá todo lá, é só continuar de onde parou."}]}},

 upgrade:{nome:"Upgrade Pro · assinantes",cor:"c5",
  desc:"Toda a base de assinantes que ainda não é Pro. Dia 1, 2 e 3 é mensagem; no Dia 4 liga. Mova a ficha conforme a conversa — o número de dias na coluna é real.",
  cols:[["dia1","Dia 1 · Oi, tudo bem?"],["dia2","Dia 2 · Oi de novo"],["dia3","Dia 3 · Oi e apagar"],["ligar","Dia 4 · Ligar"],["renovou","Fez upgrade"],["nao_renovou","Não fez upgrade"],["duvida","Na dúvida"]],
  ativ:{
   dia1:[{t:"Mandar \"Oi, tudo bem?\"",m:"Oi {p}, tudo bem?"},
         {t:"Se respondeu: apresentar o VANT Pro",nota:"Anote como ele respondeu. Se ele respondeu, conte do Pro com o número dele (o que ele faz por mês está nos Dados)."}],
   dia2:[{t:"Mandar \"Oi, tudo bem?\" de novo",m:"Oi {p}, tudo bem?"}],
   dia3:[{t:"Mandar \"Oi, tudo bem?\" e apagar",nota:"Manda a mensagem e apaga pra todos. A notificação fica no celular dele e dá curiosidade de abrir a conversa."}],
   ligar:[{t:"Ligar pra ele",nota:"Ligue pelo WhatsApp ou pelo telefone. Anote aqui como foi a ligação e o motivo se não quiser."}],
   renovou:[{t:"Confirmar que o Pro liberou",m:"{p}, confirmado: seu VANT Pro está liberado! Qualquer dúvida me chama aqui."}],
   nao_renovou:[{t:"Anotar o motivo",nota:"OBRIGATÓRIO. Por que ele não quis o Pro? Preço, não viu valor, não usa o banco… esse é o dado da campanha."}],
   duvida:[{t:"Anotar a dúvida e quando voltar",nota:"O que falta pra ele decidir? Escreva a dúvida e o dia de chamar de novo."}]}},

 resgate:{nome:"Trial que não assinou",cor:"c3",
  desc:"Quem já passou pelos 3 dias de teste e nunca assinou (16/11). Dividido meio a meio entre os closers. Dia 1, 2 e 3 é mensagem; no Dia 4 liga. Quem assinar cai sozinho em Assinou.",
  cols:[["dia1","Dia 1 · Oi, tudo bem?"],["dia2","Dia 2 · Oi de novo"],["dia3","Dia 3 · Oi e apagar"],["ligar","Dia 4 · Ligar"],["assinou","Assinou"],["nao_assinou","Não assinou"],["duvida","Na dúvida"]],
  ativ:{
   dia1:[{t:"Mandar \"Oi, tudo bem?\"",m:"Oi {p}, tudo bem? Aqui é {eu} da Vant."},
         {t:"Se respondeu: perguntar o que faltou no teste",nota:"Anote com as palavras dele o que faltou pra assinar: preço, tempo, não entendeu o app, achou que não precisava."}],
   dia2:[{t:"Mandar \"Oi, tudo bem?\" de novo",m:"Oi {p}, tudo bem?"}],
   dia3:[{t:"Mandar \"Oi, tudo bem?\" e apagar",nota:"Manda a mensagem e apaga pra todos. A notificação fica no celular dele e dá curiosidade de abrir a conversa."}],
   ligar:[{t:"Ligar pra ele",nota:"Ligue pelo WhatsApp ou pelo telefone. Anote como foi e o motivo se não quiser."}],
   assinou:[{t:"Confirmar que o acesso liberou",m:"{p}, confirmado: sua assinatura da Vant está ativa! Seu histórico do teste continua lá. Qualquer dúvida me chama aqui."}],
   nao_assinou:[{t:"Anotar o motivo",nota:"OBRIGATÓRIO. Por que ele não assinou depois do teste? Esse é o dado da campanha."}],
   duvida:[{t:"Anotar a dúvida e quando voltar",nota:"O que falta pra ele decidir? Escreva a dúvida e o dia de chamar de novo."}]}},

 base:{nome:"Base geral",cor:"c4",
  desc:"Quem criou conta e nunca virou nada. O maior bolo e o mais frio — só entra na fila quando o resto estiver limpo.",
  cols:[["frio","Nunca usou"],["acordou","Abriu o app"],["usou","Registrou venda"],["virou","Virou teste"]],
  ativ:{
   frio:[
    {t:"Mandar a mensagem de resgate",m:"Oi {p}, tudo bem? Aqui é {eu} da Vant.\n\nVi que você criou sua conta mas ainda não chegou a usar. Acontece, o corre é pesado.\n\nMe fala o que te travou?"},
    {t:"Perguntar o que travou",nota:"Se ele responder, anote aqui. É o dado mais valioso que a gente não tem: por que 408 pessoas criaram conta e sumiram."}],
   acordou:[{t:"Ensinar a primeira venda no DEFCON",m:"{p}, vi que você abriu o app! Boa.\n\nO próximo passo é registrar sua primeira venda — depois dela a Vant começa a te mostrar número de verdade.\n\nQuer que eu te mostre como?"}],
   usou:[{t:"Mostrar o resultado e oferecer o teste",m:"{p}, você já registrou venda na Vant — isso é ótimo.\n\nQuem faz isso costuma não largar mais. Quer que eu libere um teste completo pra você ver o resto do app?"}],
   virou:[{t:"Passar para a esteira de Trial",nota:"Ao marcar, a ficha sai daqui e entra no Dia 1 do Trial."}]}}
};

/* texto original de cada atividade, pra "voltar ao padrão" */
const E_PADRAO=JSON.parse(JSON.stringify(E));
const chaveAtiv=(f,i)=>`${f.e}/${etapaDe(f)}/${i}`;
/* mensagens editadas no CRM (crm_ajustes.mensagens) por cima do texto padrão do arquivo */
function aplicarAjustes(){
 const M=(AJUSTES&&AJUSTES.mensagens)||{};
 for(const e of Object.keys(E)) for(const c of Object.keys(E[e].ativ)) E[e].ativ[c].forEach((a,i)=>{
  const p=E_PADRAO[e].ativ[c][i], o=M[`${e}/${c}/${i}`];
  a.t=o?o.t:p.t; if(p.m!==undefined) a.m=o?o.m:p.m; a.editada=!!o;
 });
 const mt=(AJUSTES&&AJUSTES.metas)||{};
 META={contatos:Math.max(1,+mt.contatos||10), vendas:Math.max(0,+(mt.vendas??1))};
}

/* ===== CARREGADOR ===== */
/* assinatura de pé = ativa, ou com a renovação atrasada (ainda tem acesso). "Começou e não pagou",
   encerrada e cancelada não pagam nada hoje (Alex Junio, 30/11: o CRM mostrava R$ 418,80 "por mês"
   e "1 cobrança feita" para um Pix anual que nunca foi pago). */
const assinaturaDePe=h=>/^(assinatura ativa|pagamento atrasado)$/i.test(String(h&&h.situacao||"").trim());
function hotDe(c){
  const mail=(c.email||"").toLowerCase().trim();
  const zap=(c.whatsapp||"").replace(/\D/g,"");
  return HOT.find(h=>(h.user_id&&c.user_id&&h.user_id===c.user_id)
    || (mail&&(h.email||"").toLowerCase()===mail)
    || (zap.length>=8&&(h.telefone||"").replace(/\D/g,"").slice(-8)===zap.slice(-8))) || null;
}

const PROBLEMAS=[];
async function chamar(nome, args){
  try{
    const r = args ? await sb.rpc(nome,args) : await sb.rpc(nome);
    if(r.error){ PROBLEMAS.push(nome+": "+r.error.message); return null; }
    return r.data;
  }catch(e){ PROBLEMAS.push(nome+": "+(e.message||e)); return null; }
}
function mostrarProblemas(){
  const d=document.getElementById("diag"); if(!d) return;
  if(!PROBLEMAS.length){ d.hidden=true; return; }
  d.hidden=false;
  d.innerHTML='<b>O CRM abriu, mas parte dos dados não veio:</b><ul style="margin:8px 0 0;padding-left:18px">'
    + PROBLEMAS.map(t=>'<li>'+t.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]))+'</li>').join('')
    + '</ul><p style="margin:9px 0 0;font-size:12px">Manda essa lista pro Claude que ele conserta.</p>';
}

async function carregarTudo(){
  PROBLEMAS.length=0;
  /* Tudo de uma vez: antes eram 12 chamadas em fila (uma esperava a outra). */
  const dono=ehDono();
  const [g0, n, rel, hot, conv, afil, cfg, est, vendas, fTrial, fRel, fInad, fParc, pkit, ajustes, fUp, fRes, mRes] = await Promise.all([
    dono ? chamar("crm_faturamento") : Promise.resolve(null),
    chamar("crm_numeros"),
    chamar("crm_relatorio_mensal"),
    chamar("crm_hotmart_lista"),
    chamar("crm_conversas_lista"),
    chamar("crm_afiliados",{p_mes:MES_AFIL}),           // comercial recebe sem os campos de dinheiro
    dono ? chamar("crm_afiliados_config") : Promise.resolve(null),
    chamar("crm_estado_lista"),
    chamar("crm_vendas_hoje"),
    chamar("crm_funil",{p_pipeline:"trial"}),
    chamar("crm_funil",{p_pipeline:"relacionamento"}),
    chamar("crm_funil",{p_pipeline:"inadimplente"}),
    chamar("crm_funil",{p_pipeline:"parceiro"}),
    chamar("crm_parceiros_kit"),
    chamar("crm_ajustes_ler"),
    chamar("crm_funil",{p_pipeline:"upgrade_pro"}),
    chamar("crm_funil",{p_pipeline:"resgate_trial"}),
    chamar("crm_resgate_metas"),
  ]);
  META_RESGATE = mRes || null;
  AJUSTES = ajustes || {}; aplicarAjustes();
  const g = g0 || {};
  GRANA={total:+g.total||0,pagamentos:+g.pagamentos||0,ticket:+g.ticket||0,desde:g.desde||"—",
    d7:+g.d7||0,d7Pag:+g.d7_qtd||0,mes:+g.mes||0,
    naoPagas:+g.nao_pagas||0,naoPagasQtd:+g.nao_pagas_qtd||0,
    atraso:+g.atraso||0,atrasoQtd:+g.atraso_qtd||0,
    encerradas:+g.encerradas||0,encerradasQtd:+g.encerradas_qtd||0,
    recorrente:+g.recorrente||0,recorrenteQtd:+g.recorrente_qtd||0,
    renovMes:+g.renov_mes||0,renovMesValor:+g.renov_mes_valor||0,novasMes:+g.novas_mes||0,
    dias:(g.dias||[]).map(x=>[x.d,+x.v])};
  if(n) NUM=Object.assign(NUM, n);
  REL = rel || [];
  HOT = hot || [];
  CONV = {};
  for(const m of (conv||[])){
    (CONV[m.cartao]=CONV[m.cartao]||[]).push({de:m.de,t:m.texto,q:quando(m.criado_em),ts:m.criado_em,origem:m.origem});
  }
  AFIL = afil || [];
  PKIT = pkit || [];
  if(cfg) AFIL_CFG=Object.assign(AFIL_CFG,cfg);
  VENDAS = vendas || null;
  HOJE=hojeZero();
  EST={};
  for(const e of (est||[])) EST[e.cartao]=normEst(e);
  const FUNIS={trial:fTrial, relacionamento:fRel, inadimplente:fInad, parceiro:fParc, upgrade_pro:fUp, resgate_trial:fRes};

  const pipes=["upgrade_pro","resgate_trial","trial","relacionamento","inadimplente","parceiro"];
  QTD={}; F=[]; let id=0;
  for(const pipe of pipes){
    const dados = FUNIS[pipe];
    if(!dados) continue;
    const est=DE_PIPE[pipe], mapa=DE_ETAPA[pipe];
    for(const c of (dados.cartoes||[])){
      try{
        const col=mapa[c.etapa]; if(!col) continue;
        if(String(c.status||"aberto")!=="aberto" && col!=="assinou" && pipe!=="upgrade_pro" && pipe!=="resgate_trial") continue;
        const k=est+"/"+col; QTD[k]=(QTD[k]||0)+1;
        const h=hotDe(c)||null;
        F.push({id:id++, cartaoId:c.id, e:est, c:col,
          n:String(c.nome||"—").split(" ").slice(0,2).join(" "),
          ref:c.ref||h?.origem||"—",
          zap:"·"+String(c.whatsapp||h?.telefone||"").replace(/\D/g,"").slice(-4),
          tel:telZap(c.whatsapp)||telZap(h?.telefone),
          conversa:(CONV[c.id]||[]),
          email:c.email||h?.email||"", cidade:c.cidade||"",
          d:Number(c.dias_na_etapa)||0,
          trava:(Number(c.dias_na_etapa)||0)>=1?(Number(c.dias_na_etapa)||0):0,
          entrou:c.criado_em||null, fim:(pipe==="trial"||pipe==="resgate_trial")?(c.trial_end||null):null,
          // Pix da renovação não pago (Hotmart PAST_DUE): ainda tem acesso, não cancelou
          atrasado:!!(h&&/atrasad/i.test(h.situacao||"")),
          // data da próxima cobrança: a da Hotmart manda; a da Vant é reserva
          renova:(h&&h.cobra_em?deBR(h.cobra_em):null)||c.period_end||null,
          // só quem tem assinatura de pé (ativa ou com renovação atrasada) "paga"; quem começou e não pagou, encerrou ou cancelou, não
          pago:h&&h.valor&&assinaturaDePe(h)?Number(h.valor):null, anual:!!(h&&/anual/i.test(h.plano||"")), notas:c.notas||"",
          feitasBanco:c.feitas||[], hot:h, faz:c.faz||null, parceiro:c.parceiro||null, resp:c.responsavel||null});
      }catch(e){ PROBLEMAS.push("cartão "+(c&&c.id)+": "+(e.message||e)); }
    }
  }
  // esteira/coluna movida à mão (só vale enquanto o banco não mexeu no cartão)
  for(const f of F){ const e=EST[f.cartaoId]; if(e&&e.esteira&&maoVale(f)) f.e=e.esteira; }
  // cada pessoa da equipe só carrega as fichas dela (fila, alertas, esteiras e contagens)
  if(minhaVisao()){ const antes=F.length; F=F.filter(visivelPraMim); if(!F.length&&antes) PROBLEMAS.push("Nenhuma ficha sua nas esteiras agora."); }
  QTD={}; for(const f of F){ const k=f.e+"/"+etapaDe(f); QTD[k]=(QTD[k]||0)+1; }
  BASES={base:NUM.contas,abriram:NUM.abriram,venderam:NUM.venderam,assinaram:NUM.assinaram,
    trial:QTD["trial/dia1"]||0,pagante:NUM.pagando||GRANA.recorrenteQtd,
    atraso:GRANA.atrasoQtd,parou:GRANA.encerradasQtd,frio:QTD["base/frio"]||0};

  FICHAS=[];
  for(const f of F){
    try{ FICHAS.push({...f, ...avaliar(f)}); }
    catch(e){ PROBLEMAS.push("prioridade de "+f.n+": "+(e.message||e)); }
  }
  FICHAS.sort((a,b)=>b.score-a.score);
  if(!F.length&&!minhaVisao()) PROBLEMAS.push("Nenhum cartão veio das esteiras (crm_funil devolveu vazio).");
  mostrarProblemas();
}

/* ===== util ===== */
const hojeZero=()=>{const d=new Date();d.setHours(0,0,0,0);return d;};
let HOJE=hojeZero();
/* aceita "2026-09-22" e tambem o timestamp completo que vem do banco */
function dias(s){
 if(!s) return 0;
 const t = (s instanceof Date) ? s : new Date(String(s).length<=10 ? String(s)+"T12:00:00" : s);
 if(isNaN(t)) return 0;
 return Math.round((t-HOJE)/86400000);
}
/* data do banco -> 22/09/2026 */
const dbr=v=>{ if(!v) return "—"; const t=String(v); if(/^\d{2}\/\d{2}/.test(t)) return t; return t.slice(8,10)+"/"+t.slice(5,7)+"/"+t.slice(0,4); };
/* "22/09/2026" (como a Hotmart devolve) -> "2026-09-22" */
const deBR=v=>{ const m=/^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(v||"")); return m?`${m[3]}-${m[2]}-${m[1]}`:null; };
/* telefone brasileiro -> digitos com DDI, pronto pro wa.me */
function telZap(v){
 let d=String(v||"").replace(/\D/g,""); if(!d) return "";
 if(d.startsWith("0")) d=d.slice(1);
 if(d.length===10||d.length===11) d="55"+d;
 return d.length>=12&&d.length<=13 ? d : "";
}
/* abre o WhatsApp do vendedor com a mensagem pronta — custo zero, sem API */
const linkZap=(f,texto)=>f.tel?`https://wa.me/${f.tel}${texto?"?text="+encodeURIComponent(texto):""}`:null;
function abrirZap(f,texto){
 const u=linkZap(f,texto); if(!u){toast("Essa ficha não tem WhatsApp");return false;}
 window.open(u,"_blank","noopener"); return true;
}
/* timestamp do banco -> "hoje 14:32" / "ontem 09:10" / "21/09 09:10" */
function quando(ts){
 const t=new Date(ts); if(isNaN(t)) return "";
 const hm=t.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
 const d=Math.round((new Date(t.getFullYear(),t.getMonth(),t.getDate())-HOJE)/86400000);
 return (d===0?"hoje":d===-1?"ontem":t.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}))+" "+hm;
}
const brl=v=>"R$ "+(Number(v)||0).toFixed(2).replace(".",",").replace(/\B(?=(\d{3})+(?!\d))/g,".");
const esc=s=>String(s).replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
function toast(t){const e=document.getElementById("toast");e.textContent=t;e.dataset.on="1";clearTimeout(e._t);e._t=setTimeout(()=>e.dataset.on="0",2000);}

/* ===== TEMPERATURA DO LEAD =====
   Nao e sensacao, e comportamento: quanto a pessoa ja usou o app e quanto
   ja faturou DENTRO dele durante o teste. Quem faturou tem argumento pronto. */
function temperatura(f){
 const msgs=(f.conversa||[]).length;
 const respondeu=(f.conversa||[]).some(m=>m.de!=="eu");
 const fat=f.faturou||0, ven=f.vendas||0;
 if(f.c==="lp") return {n:"Ainda não é usuário",ic:"📄",cor:"dim",
   why:`Deixou contato na landing page e não criou conta. Não dá pra falar de resultado ainda — a conversa aqui é destravar o cadastro.`,msgs,respondeu};
 if(f.e!=="trial"&&f.e!=="base") return null;
 if(fat>=100&&ven>=10) return {n:"Pronto pra fechar",ic:"🔥",cor:"bad",
   why:`Registrou <b>${ven} vendas</b> e <b>${brl(fat)}</b> dentro da Vant durante o teste. Ele já viu o valor — é só pedir a decisão usando o número dele.`,
   msgs,respondeu};
 if(fat>0||ven>0) return {n:"Morno",ic:"🌤️",cor:"warn",
   why:`Mexeu no app (${ven} venda${ven===1?"":"s"}, ${brl(fat)}) mas ainda não pegou ritmo. Falta mostrar o DEFCON.`,msgs,respondeu};
 if(f.usoDias>0) return {n:"Morno",ic:"🌤️",cor:"warn",
   why:`Abriu o app mas não registrou nenhuma venda. É aqui que a maioria some.`,msgs,respondeu};
 return {n:"Frio",ic:"❄️",cor:"dim",
   why:`Não abriu o app nenhuma vez. Quem não registra venda assina em 1,5% dos casos.`,msgs,respondeu};
}

/* ===== prioridade ===== */
function avaliar(f){
 let u=0,d=0,p="";
 if(f.e==="upgrade"){
  const c=etapaDe(f), fz=f.faz||{}, mes=+fz.mes||0, ant=+fz.mes_passado||0;
  const quanto=mes>0||ant>0?` Faz <b>${brl(Math.max(mes,ant))}</b> por mês na Vant${fz.dias_30?` (${fz.dias_30} dias de venda em 30)`:""}.`:" Ainda não registrou vendas este mês.";
  const fechado=c==="renovou"||c==="nao_renovou";
  u=fechado?5:c==="ligar"?90:c==="duvida"?80:c==="dia3"?75:c==="dia2"?70:68; d=60+Math.min(30,Math.round(Math.max(mes,ant)/200));
  p=fechado?(c==="renovou"?"<b>Fez upgrade pro Pro.</b>":"<b>Não fez upgrade.</b> Confira se o motivo está anotado.")
   :c==="ligar"?`<b>Dia de ligar.</b> Já foram 3 mensagens sem resposta.${quanto}`
   :c==="duvida"?`<b>Está na dúvida.</b> Veja a nota e chame no dia combinado.${quanto}`
   :`Assinante do Essencial, campanha de upgrade pro Pro (${(E.upgrade.cols.find(x=>x[0]===c)||[c,c])[1]}).${quanto}`;
  if(!fechado&&f.d>=1) p+=` <b>Parado há ${Math.round(f.d)} dia${Math.round(f.d)===1?"":"s"} nessa coluna.</b>`;
  return{score:Math.round(u*.55+d*.3+Math.min(30,f.d*1.1)*.15),porque:p};
 }
 if(f.e==="resgate"){
  const c=etapaDe(f), fechado=MOVIDAS.resgate.fim.includes(c);
  const quando=f.fim?` O teste acabou em <b>${esc(String(f.fim).slice(8,10)+"/"+String(f.fim).slice(5,7))}</b>.`:"";
  u=fechado?5:c==="ligar"?88:c==="duvida"?78:c==="dia3"?72:c==="dia2"?68:65; d=55;
  p=fechado?(c==="assinou"?"<b>Assinou.</b>":"<b>Não assinou.</b> Confira se o motivo está anotado.")
   :c==="ligar"?`<b>Dia de ligar.</b> Já foram 3 mensagens sem resposta.${quando}`
   :c==="duvida"?`<b>Está na dúvida.</b> Veja a nota e chame no dia combinado.${quando}`
   :`Passou pelo teste e não assinou (${(E.resgate.cols.find(x=>x[0]===c)||[c,c])[1]}).${quando}`;
  if(!fechado&&f.d>=1) p+=` <b>Parado há ${Math.round(f.d)} dia${Math.round(f.d)===1?"":"s"} nessa coluna.</b>`;
  return{score:Math.round(u*.55+d*.3+Math.min(30,f.d*1.1)*.15),porque:p};
 }
 if(f.c==="acabou"){u=100;d=55;
  p=`<b>Travado há ${f.trava} dias e sem motivo registrado.</b> O teste acabou e ninguém falou com essa pessoa. Enquanto o motivo não for escrito, ela conta como <b>lead sem contato</b> nas suas métricas.`;}
 else if(f.c==="renova"){const k=dias(f.renova);u=k<=3?100:95;d=95;
  p=`Renova em <b>${k} dia${k===1?"":"s"}</b> e paga <b>${brl(f.pago)}</b> por ${f.anual?"ano":"mês"}. Avisar antes custa uma mensagem; recuperar depois falha em 88% dos casos.`;}
 else if(f.e==="perdido"&&f.atrasado){u=95;d=85;
  p=`<b>Pagamento atrasado, não cancelou.</b> A renovação de <b>${brl(f.pago)}</b> no Pix não foi paga e ele ainda está com acesso por poucos dias. É lembrar de pagar o Pix — não é resgate.`;}
 else if(f.e==="perdido"){u=f.d<=7?85:f.d<=15?50:22;d=80;
  p=f.d<=7?`Saiu há <b>${Math.round(f.d)} dias</b>. Essa é a janela: quem volta, volta na primeira semana.`
          :`Saiu há <b>${Math.round(f.d)} dias</b> e ninguém perguntou por quê. Não é mais venda — é descobrir o motivo antes que vire padrão.`;}
 else if(f.c==="lp"){u=f.d<=3?78:f.d<=14?55:f.d<=45?35:18;d=45;
  p=f.d<=3?`Deixou o contato na página <b>há ${Math.round(f.d)} dia${Math.round(f.d)===1?"":"s"}</b> e ainda não criou conta. É agora: quem levantou a mão ontem responde; quem levantou há um mês, não.`
   :`Deixou o contato na página há <b>${Math.round(f.d)} dias</b> e nunca criou conta. São <b>${NUM.leads_sem_conta} pessoas</b> nessa situação — vale um toque leve, sem insistir.`;}
 else if(f.e==="trial"){
  const T=temperatura(f), quente=T&&T.n==="Pronto pra fechar";
  const kFim=f.fim?dias(f.fim):null;
  if(quente){u=100;d=85;
   p=`<b>Pronto pra fechar.</b> Registrou <b>${f.vendas} vendas</b> e <b>${brl(f.faturou)}</b> dentro da Vant${kFim!==null?`, e o teste ${kFim<=0?"<b>acaba hoje</b>":`acaba em <b>${kFim} dia${kFim===1?"":"s"}</b>`}`:""}. Não precisa convencer — mostra o número dele e pede a decisão.`;}
  else if(f.c==="dia3"){u=98;d=70;p=`<b>O teste acaba hoje.</b> Quem usa o app em 2 dias diferentes assina em 46% dos casos. É a última conversa possível.`;}
  else if(f.c==="dia2"){u=f.trava?80:65;d=55;
   p=f.trava?`<b>Travado há ${f.trava} dia.</b> A atividade do Dia 2 não foi feita, então o Dia 3 não abriu — ele está parado esperando você.`
            :`Segundo dia. <b>Quem usa 2 dias converte a 46%; quem usa 1, a 18%.</b> Hoje é o dia que dobra a chance.`;}
  else{u=60;d=50;p=`Entrou agora. <b>82% dos testes do histórico acabaram sem uma única mensagem</b> — a primeira conversa é o que impede isso.`;}
  if(T&&T.respondeu&&!quente){u=Math.max(u,88);
   p+=` <b>Ele respondeu no WhatsApp e está esperando.</b>`;}}
 else{u=f.c==="usou"?55:f.c==="acordou"?45:25;d=35;
  p=f.c==="frio"?`Criou conta e nunca abriu o app. São <b>${QTD["base/frio"]||0} iguais a esse</b>. Volume alto, chance baixa.`
                :`Já mexeu no app mas não virou teste. <b>Quem registra uma venda converte 25× mais.</b>`;}
 return{score:Math.round(u*.55+d*.3+Math.min(30,f.d*1.1)*.15),porque:p};
}
const byId=id=>FICHAS.find(f=>f.id===id);

/* ===== estado ===== */
/* O estado de trabalho (coluna movida à mão, atividades feitas, notas, "resolvido/perdido")
   mora no BANCO (tabela crm_estado), indexado pelo id do cartão — o que o Yan marca, o Rick vê.
   Antes ficava no navegador, indexado pela ORDEM em que os cartões chegavam: bastava a ordem
   mudar pra nota de uma pessoa aparecer na ficha de outra. */
const K="crm-orbis-v2";
try{localStorage.removeItem("crm-orbis-v1");}catch(e){}
let S={pos:0,conv:{}};
try{const g=localStorage.getItem(K);if(g)S=Object.assign(S,JSON.parse(g));}catch(e){}
const salvar=()=>{try{localStorage.setItem(K,JSON.stringify(S));}catch(e){}};
let EST={};
const normEst=e=>({esteira:e.esteira||null,etapa:e.etapa||null,etapa_base:e.etapa_base||null,
  fechado:e.fechado||null,fechado_em:e.fechado_em||null,feitas:e.feitas||{},notas:e.notas||{}});
const estDe=f=>EST[f.cartaoId]||(EST[f.cartaoId]=normEst({}));
async function gravarEstado(f,patch){
 const e=estDe(f);
 Object.assign(e,patch);                                   // resposta imediata na tela
 if("fechado" in patch) e.fechado_em=patch.fechado?new Date().toISOString():null;
 if(patch.notas) e.notas=Object.assign({},e.notas,patch.notas);
 try{
  const {data,error}=await sb.rpc("crm_estado_salvar",{p_cartao:f.cartaoId,p_patch:patch});
  if(error) throw error;
  if(data) EST[f.cartaoId]=normEst(data);
  if(f.e==="resgate") void atualizarMetaResgate();
  return true;
 }catch(err){ PROBLEMAS.push("salvar no banco ("+f.n+"): "+(err.message||err)); mostrarProblemas(); return false; }
}
/* a mão só vale enquanto o banco não mexer no cartão: se o sync mudou a etapa, a mão perde */
const maoVale=f=>{const e=EST[f.cartaoId]; return !!(e&&e.etapa_base===f.c);};
const etapaDe=f=>{const e=EST[f.cartaoId]; return (e&&e.etapa&&maoVale(f))?e.etapa:f.c;};
const MS_DIA=864e5;
/* "Resolvido"/"Perdido" somem da fila; "Respondeu" volta amanhã; "Falei, sem resposta" volta em 2 dias */
const contatoErrado=f=>{const e=EST[f.cartaoId]; return !!(e&&e.fechado==="contato_errado");};
function escondida(f){
 const e=EST[f.cartaoId]; if(!e||!e.fechado) return false;
 if(e.fechado==="contato_errado") return true;          // sai da fila até corrigir o número (não depende da etapa)
 if(!maoVale(f)) return false;
 if(e.fechado==="ganhou"||e.fechado==="perdido") return true;
 const t=e.fechado_em?new Date(e.fechado_em).getTime():0;
 return (Date.now()-t) < (e.fechado==="aguarda"?2*MS_DIA:MS_DIA);
}
const fechados=()=>Object.values(EST).filter(e=>e.fechado);
const mesmoDia=ts=>{if(!ts)return false;const d=new Date(ts);return d.getFullYear()===HOJE.getFullYear()&&d.getMonth()===HOJE.getMonth()&&d.getDate()===HOJE.getDate();};
/* "contato" = pessoa que recebeu mensagem pelo CRM hoje OU teve desfecho marcado hoje.
   Antes só o desfecho contava — o Yan mandava 30 mensagens e a meta ficava em 0. */
function contatosHoje(){
 const ids=new Set();
 FICHAS.forEach(f=>{ if(convDe(f).some(m=>m.de==="eu"&&m.origem!=="sistema"&&m.ts&&mesmoDia(m.ts))) ids.add(f.cartaoId); });
 Object.entries(EST).forEach(([id,e])=>{ if(e.fechado&&e.fechado!=="contato_errado"&&mesmoDia(e.fechado_em)) ids.add(+id); });
 return ids.size;
}
const notaDe=(f,i)=>String((estDe(f).notas||{})[String(i)]||"");
/* Descrição do lead (Rick, 23/10): texto livre que fica À MOSTRA no cartão da esteira, sem abrir.
   Mora em crm_estado.notas.desc — mesma gravação das notas das atividades. */
const descDe=f=>String((estDe(f).notas||{}).desc||"");
function ligarDesc(root,f){
 const ta=root.querySelector("[data-desc]"); if(!ta) return;
 let antes=ta.value;
 const gravar=async()=>{ if(ta.value===antes) return; antes=ta.value;
   if(await gravarEstado(f,{notas:{desc:ta.value.trim()}})){ toast("Descrição salva"); renderEsteiras(); } };
 ta.addEventListener("blur",()=>void gravar());
 ta.addEventListener("keydown",e=>{ if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); ta.blur(); } });
}
/* "travado" só existe onde há atividade que destrava: Trial (dias 1–3) e Pagantes. Lead da LP e Base só "estão" ali. */
const travaDe=f=>{const c=etapaDe(f); return ((f.e==="trial"&&c!=="lp"&&c!=="acabou")||f.e==="pagante")?f.trava:0;};
const atividades=f=>E[f.e].ativ[etapaDe(f)]||[];
const feitasDe=f=>(estDe(f).feitas||{})[etapaDe(f)]||[];
const tudoFeito=f=>{const a=atividades(f);return a.length>0&&feitasDe(f).length>=a.length;};
const fila=()=>FICHAS.filter(f=>!escondida(f));
const atual=()=>{const q=fila();return q[Math.min(S.pos,q.length-1)]||null;};
/* conversa = historico real + o que foi enviado nesta sessao */
const convDe=f=>[...(f.conversa||[]),...(S.conv[f.cartaoId]||[])];
async function gravarMsg(f,de,texto){
 texto=String(texto||"").trim(); if(!texto) return false;
 const agora=new Date().toISOString();
 try{
  const {data,error}=await sb.rpc("crm_msg_gravar",{p_cartao:f.cartaoId,p_de:de,p_texto:texto});
  if(error) throw error;
  (f.conversa=f.conversa||[]).push({de,t:data.texto,q:quando(data.criado_em),ts:data.criado_em,origem:"crm"});
  return true;
 }catch(e){
  // sem banco, guarda no navegador pra não perder
  (S.conv[f.cartaoId]=S.conv[f.cartaoId]||[]).push({de,t:texto,q:quando(agora),ts:agora,origem:"local"});
  salvar(); PROBLEMAS.push("gravar mensagem: "+(e.message||e)); mostrarProblemas();
  return false;
 }
}
const enviar=(f,texto)=>gravarMsg(f,"eu",texto);
/* REGRA DE CUSTO (doc oficial da Meta, 2026):
   - mensagem RECEBIDA nunca e cobrada
   - responder dentro da janela de 24h (conversa de servico) e GRATIS desde 01/11/2024
   - so custa iniciar conversa fora da janela, com modelo aprovado */
function janela(f){
 const c=convDe(f);
 const ultimaDele=[...c].reverse().find(m=>m.de!=="eu");
 return ultimaDele?{free:true,quando:ultimaDele.q}:{free:false,custo:0.21};
}
/* quantas do dia sao gratis e quantas custariam */
/* medidas tiradas das conversas registradas: quanto o vendedor demora pra responder
   e em que horas os leads mais respondem */
function temposDeConversa(){
 const esperas=[], horas=Array(24).fill(0); let respostasDele=0;
 FICHAS.forEach(f=>{
  const c=convDe(f).filter(m=>m.ts&&m.origem!=="sistema").sort((a,b)=>new Date(a.ts)-new Date(b.ts));
  for(let i=0;i<c.length;i++){
   if(c[i].de!=="ele") continue;
   respostasDele++; horas[new Date(c[i].ts).getHours()]++;
   const prox=c.slice(i+1).find(m=>m.de==="eu");
   if(prox) esperas.push((new Date(prox.ts)-new Date(c[i].ts))/60000);
  }
 });
 const media=esperas.length?esperas.reduce((a,b)=>a+b,0)/esperas.length:null;
 let pico=null,max=0; horas.forEach((v,h)=>{if(v>max){max=v;pico=h;}});
 return {media,respondidas:esperas.length,respostasDele,pico,picoQtd:max};
}
function mensagensDoDia(){
 let enviadas=0,respostas=0,pessoas=new Set();
 FICHAS.forEach(f=>convDe(f).forEach(m=>{
  if(!m.ts||dias(m.ts)!==0||m.origem==="sistema") return;
  if(m.de==="eu"){enviadas++;pessoas.add(f.id);} else respostas++;
 }));
 return {enviadas,respostas,pessoas:pessoas.size};
}
const custoDoDia=()=>({gratis:mensagensDoDia().enviadas,pagas:0,valor:0});
/* quem está logado assina a mensagem: "o Paulo", "a Rayanne" (crm_equipe.artigo) */
function euNaMensagem(){
 const p=EQUIPE.find(x=>x.user_id===EU);
 return p&&p.nome ? (p.artigo==="a"?"a ":"o ")+p.nome : "a equipe";
}
function msgDe(f,a){
 if(!a.m)return null;
 return a.m.replace(/\{p\}/g,f.n.split(" ")[0]).replace(/\{eu\}/g,euNaMensagem())
           .replace(/\{renova\}/g,f.renova?f.renova.slice(8,10)+"/"+f.renova.slice(5,7):"");
}
function feitasCom(f,i,on){
 const e=estDe(f),k=etapaDe(f),arr=[...((e.feitas||{})[k]||[])],j=arr.indexOf(i);
 if(on&&j<0)arr.push(i); if(!on&&j>=0)arr.splice(j,1);
 return Object.assign({},e.feitas,{[k]:arr});
}
function marcar(f,i,on){ void gravarEstado(f,{feitas:feitasCom(f,i,on)}); }
function avancar(f){
 const cols=E[f.e].cols,at=etapaDe(f),i=cols.findIndex(c=>c[0]===at);
 if(f.e==="trial"&&at==="dia3"){mover(f,"assinou");return;}
 if(i>=0&&i<cols.length-1)mover(f,cols[i+1][0]);
}
async function moverUpgrade(f,destino,abrirDepois){
 const e=estDe(f); const antes={c:f.c,d:f.d,etapa:e.etapa,base:e.etapa_base};
 f.c=destino; f.d=0; e.etapa=null; e.etapa_base=null;              // resposta na hora
 Object.assign(f,avaliar(f));
 QTD={}; for(const x of FICHAS){ const q=x.e+"/"+etapaDe(x); QTD[q]=(QTD[q]||0)+1; }
 toast(f.n.split(" ")[0]+" → "+((E[f.e].cols.find(c=>c[0]===destino)||[0,destino])[1]));
 render(); if(abrirDepois) abrir(f.id);
 const {error}=await sb.rpc("crm_mover",{p_cartao:f.cartaoId,p_etapa:destino,p_status:(MOVIDAS[f.e]||MOVIDAS.upgrade).status[destino]||"aberto"});
 if(error){ Object.assign(f,{c:antes.c,d:antes.d}); e.etapa=antes.etapa; e.etapa_base=antes.base;
   PROBLEMAS.push("mover no banco ("+f.n+"): "+error.message); mostrarProblemas(); render(); return; }
 if(f.e==="resgate") void atualizarMetaResgate();
}
function mover(f,destino){
 if(ehMovida(f.e)&&E[f.e].cols.some(c=>c[0]===destino)){ void moverUpgrade(f,destino,true); return; }
 // Trial > Assinou entra sozinho em Pagantes
 if(f.e==="trial"&&destino==="assinou"){
   void gravarEstado(f,{esteira:"pagante",etapa:"novo",etapa_base:f.c}); f.e="pagante";
   toast(f.n.split(" ")[0]+" entrou em Já pagantes");render();abrir(f.id);return;
 }
 void gravarEstado(f,{etapa:destino,etapa_base:f.c});
 toast("Movido para "+(E[f.e].cols.find(c=>c[0]===destino)?.[1]||destino));
 render();abrir(f.id);
}

/* ===== VENDAS DE HOJE (Hotmart, ao vivo) ===== */
/* Painel da meta do resgate: cada closer vê a dele; quem vê tudo (admin) vê todos, lado a lado. */
function metaResgateHTML(){
 const vazio='<div class="meta-resgate"></div>';
 const M=META_RESGATE; if(!M||!(M.pessoas||[]).length) return vazio;
 const pessoas=minhaVisao()?M.pessoas.filter(p=>p.user_id===EU):M.pessoas;
 if(!pessoas.length) return vazio;
 const hoje=String(M.hoje), dd=d=>String(d).slice(8,10)+"/"+String(d).slice(5,7);
 const diaN=Math.min(M.dias,Math.max(0,Math.round((new Date(hoje)-new Date(String(M.inicio)))/864e5)+1));
 const card=p=>{
  const dias=p.por_dia||[], hj=(dias.find(x=>String(x.d)===hoje)||{n:0}).n;
  const passados=dias.filter(x=>String(x.d)<=hoje), feito=passados.reduce((s,x)=>s+(+x.n||0),0);
  const alvo=p.meta*passados.length, bateu=passados.filter(x=>String(x.d)<hoje&&x.n>=p.meta).length;
  const maxN=Math.max(p.meta,...dias.map(x=>+x.n||0));
  return `<div class="stat" style="min-width:250px;flex:1">
   <div class="k">${esc(p.nome||"—")} · meta ${p.meta} leads/dia</div>
   <div class="v num">${hj} <span style="font-size:14px;color:var(--dim)">/ ${p.meta} hoje</span></div>
   <div class="meter"><i style="width:${Math.min(100,hj/p.meta*100)}%;background:var(--${hj>=p.meta?"c2":"warn"})"></i></div>
   <div class="s">${hj>=p.meta?"Meta de hoje batida.":`Faltam ${p.meta-hj} leads hoje`} · campanha ${feito}/${alvo||p.meta}${bateu?` · bateu ${bateu} dia${bateu===1?"":"s"}`:""}</div>
   <div style="display:flex;gap:3px;align-items:flex-end;height:44px;margin-top:9px" role="img" aria-label="Leads chamados por dia da campanha">
    ${dias.map(x=>{const d=String(x.d), fut=d>hoje, n=+x.n||0;
      return `<span title="${dd(d)}: ${fut?"ainda não chegou":n+" de "+p.meta}" style="flex:1;border-radius:3px 3px 0 0;min-height:3px;height:${fut?3:Math.max(3,n/maxN*100)}%;background:${fut?"var(--line)":n>=p.meta?"var(--c2)":d===hoje?"var(--c1)":"var(--warn)"}"></span>`;}).join("")}
   </div>
   <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--faint);margin-top:3px"><span>${dd(M.inicio)}</span><span>${dd((dias[dias.length-1]||{}).d||M.inicio)}</span></div>
   <div class="s" style="margin-top:6px">${p.abertos} em contato · ${p.assinaram} assinaram · ${p.leads} na lista</div></div>`;};
 return `<div class="meta-resgate"><h2 class="sec">Meta · Trial que não assinou <span style="font-weight:500;color:var(--dim);font-size:13px">dia ${diaN} de ${M.dias}</span></h2>
  <div class="strip" style="flex-wrap:wrap">${pessoas.map(card).join("")}</div>
  <p class="nota" style="margin:4px 0 14px">Conta 1 lead por dia quando você move a ficha de coluna ou marca uma atividade/nota nela. Quem assina sozinho não conta.</p></div>`;
}
/* Métricas (Rick, 16/11): a meta do resgate dia a dia, uma coluna por closer. */
function metaResgateTabelaHTML(){
 const M=META_RESGATE; if(!M||!(M.pessoas||[]).length) return "";
 const pessoas=minhaVisao()?M.pessoas.filter(p=>p.user_id===EU):M.pessoas;
 if(!pessoas.length) return "";
 const hoje=String(M.hoje), dd=d=>String(d).slice(8,10)+"/"+String(d).slice(5,7);
 const datas=(pessoas[0].por_dia||[]).map(x=>String(x.d));
 const nDe=(p,d)=>+((p.por_dia||[]).find(x=>String(x.d)===d)||{n:0}).n||0;
 const cel=(p,d)=>{ if(d>hoje) return `<td style="padding:6px 8px;text-align:right;color:var(--faint)">—</td>`;
   const n=nDe(p,d), cor=n>=p.meta?"c2":d===hoje?"c1":"warn";
   return `<td style="padding:6px 8px;text-align:right"><b class="num" style="color:var(--${cor})">${n}</b><span style="color:var(--faint)"> / ${p.meta}</span></td>`; };
 const tot=p=>{ const ds=datas.filter(d=>d<=hoje), feito=ds.reduce((s,d)=>s+nDe(p,d),0), alvo=p.meta*ds.length;
   const bateu=ds.filter(d=>d<hoje&&nDe(p,d)>=p.meta).length, pct=alvo?Math.round(feito/alvo*100):0;
   return {feito,alvo,bateu,pct,media:ds.length?Math.round(feito/ds.length):0}; };
 return `<h2 class="sec">Meta por closer · Trial que não assinou</h2>
 <div class="box pad" style="overflow-x:auto">
  <table style="width:100%;border-collapse:collapse;font-size:13px">
   <thead><tr><th style="text-align:left;padding:6px 8px;color:var(--dim);font-weight:600">Dia</th>
    ${pessoas.map(p=>`<th style="text-align:right;padding:6px 8px;color:var(--dim);font-weight:600">${esc(p.nome)} <span style="font-weight:500">· meta ${p.meta}</span></th>`).join("")}</tr></thead>
   <tbody>${datas.map((d,i)=>`<tr style="border-top:1px solid var(--line)${d===hoje?";background:var(--line)":""}"><td style="padding:6px 8px">Dia ${i+1} · ${dd(d)}${d===hoje?" <b>(hoje)</b>":""}</td>${pessoas.map(p=>cel(p,d)).join("")}</tr>`).join("")}</tbody>
   <tfoot>${[["Total até hoje",t=>`<b class="num">${t.feito}</b><span style="color:var(--faint)"> / ${t.alvo}</span>`],
             ["% da meta",t=>`<b class="num" style="color:var(--${t.pct>=100?"c2":"warn"})">${t.pct}%</b>`],
             ["Média por dia",t=>`<b class="num">${t.media}</b>`],
             ["Dias que bateu",t=>`<b class="num">${t.bateu}</b>`]].map(([rot,f])=>
     `<tr style="border-top:1px solid var(--line)"><td style="padding:6px 8px;color:var(--dim)">${rot}</td>${pessoas.map(p=>`<td style="padding:6px 8px;text-align:right">${f(tot(p))}</td>`).join("")}</tr>`).join("")}
    <tr style="border-top:1px solid var(--line)"><td style="padding:6px 8px;color:var(--dim)">Resultado</td>${pessoas.map(p=>`<td style="padding:6px 8px;text-align:right">${p.abertos} em contato · <b style="color:var(--c2)">${p.assinaram} assinaram</b></td>`).join("")}</tr></tfoot>
  </table>
  <p class="nota" style="margin:10px 0 0">Conta 1 lead por dia quando o closer move a ficha de coluna ou marca uma atividade/nota nela. Quem assina sozinho não conta. A meta não muda com o período escolhido acima: vale os ${M.dias} dias da campanha (${dd(M.inicio)} a ${dd(datas[datas.length-1]||M.inicio)}).</p>
 </div>`;
}
/* atualiza só o painel (sem redesenhar a tela: não atrapalha quem está digitando uma nota) */
async function atualizarMetaResgate(){
 const m=await chamar("crm_resgate_metas"); if(!m) return;
 META_RESGATE=m;
 document.querySelectorAll(".meta-resgate").forEach(el=>{ el.outerHTML=metaResgateHTML(); });
}
function vendasHojeHTML(){
 const v=VENDAS; if(!v) return "";
 const tot=(+v.novas||0)+(+v.renov||0), o=v.ontem||{}, totO=(+o.novas||0)+(+o.renov||0);
 const lista=(v.lista||[]);
 return `<div class="box pad" style="margin-bottom:9px;border-color:var(--c2)">
  <div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">
   <div style="font-size:10px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--c2)">Vendas hoje · Hotmart</div>
   <div class="num" style="font-size:24px;font-weight:700;letter-spacing:-.03em">${tot} <span style="font-size:12px;font-weight:600;color:var(--dim)">${v.novas} nova${v.novas===1?"":"s"} · ${v.renov} renovaç${v.renov===1?"ão":"ões"}</span></div>
   ${ehDono()?`<div class="num" style="font-size:13px;color:var(--dim)">líquido <b style="color:var(--ink)">${brl(+v.liquido||0)}</b></div>`:""}
   <div style="margin-left:auto;font-size:11.5px;color:var(--dim)">ontem: ${totO} (${o.novas||0} nova${o.novas===1?"":"s"} · ${o.renov||0} renov.)</div>
  </div>
  ${lista.length?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">${lista.map(x=>{
     const f=x.cartao?FICHAS.find(y=>y.cartaoId===x.cartao):null;
     return `<button class="pill" ${f?`data-venda="${f.id}"`:""} style="cursor:${f?"pointer":"default"};${x.tipo==="nova"?"border-color:var(--c2);color:var(--c2)":""}">${esc(x.hora)} · ${esc(String(x.nome||"—").split(" ").slice(0,2).join(" "))} · ${x.tipo==="nova"?"nova":"renov."}${ehDono()?" · "+brl(+x.liquido):""}</button>`;}).join("")}</div>`
   :`<p class="nota" style="margin:8px 0 0">Nenhuma venda aprovada ainda hoje.</p>`}
 </div>`;
}
/* 05/11 (Rick): "Renova esta semana" opens who renews, with the day, the value and the phone — one tap to call. */
function listaRenovamHTML(lista){
 const ord=[...lista].sort((a,b)=>dias(a.renova)-dias(b.renova));
 if(!ord.length) return `<div class="box pad" id="lista-renovam" style="margin-top:9px"><p class="nota" style="margin:0">Ninguém renova nos próximos 7 dias.</p></div>`;
 return `<div class="box" id="lista-renovam" style="margin-top:9px">
  ${ord.map(f=>{const k=dias(f.renova);const quando=k<0?`venceu há ${-k} dia${k===-1?"":"s"}`:k===0?"vence hoje":k===1?"vence amanhã":`em ${k} dias`;
   const msg=`Fala ${f.n.split(" ")[0]}! Passando pra avisar que a sua Vant renova ${k===0?"hoje":k===1?"amanhã":"dia "+String(f.renova).slice(8,10)+"/"+String(f.renova).slice(5,7)}. Qualquer dúvida é só me chamar aqui. 🤝`;
   return `<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line)">
    <button class="pill" data-painel="${f.id}" style="flex:1;min-width:0;text-align:left;display:flex;flex-direction:column;gap:2px;border:0;background:transparent;padding:0;cursor:pointer">
     <span style="font-weight:700;color:var(--fg)">${esc(f.n)}</span>
     <span class="num" style="font-size:11.5px;color:${k<=1?"var(--warn)":"var(--dim)"}">${quando}${f.renova?" · "+esc(String(f.renova).slice(8,10)+"/"+String(f.renova).slice(5,7)):""}${f.pago?" · "+brl(f.pago):""}</span>
    </button>
    ${f.tel?`<a class="pill" href="${linkZap(f,msg)}" target="_blank" rel="noopener" style="color:var(--c2);border-color:var(--c2);text-decoration:none;white-space:nowrap">${esc(zapFmt(f.tel))} ↗</a>`:`<span class="pill" style="white-space:nowrap">sem WhatsApp</span>`}
   </div>`;}).join("")}
  <p class="nota" style="margin:8px 14px 10px">O botão abre o seu WhatsApp já com o aviso da renovação. Toque no nome pra abrir a ficha.</p>
 </div>`;
}
/* ===== TELA HOJE ===== */
function renderHoje(){
 const q=fila(),f=atual();
 const travados=FICHAS.filter(x=>etapaDe(x)==="acabou"&&!escondida(x)).length;
 const queRenovam=FICHAS.filter(x=>etapaDe(x)==="renova");
 const renovam=queRenovam.reduce((s,x)=>s+(x.pago||0),0);
 const maxD=Math.max(...GRANA.dias.map(d=>d[1]));
 const msgs=mensagensDoDia();
  const vend=VENDAS?((+VENDAS.novas||0)+(+VENDAS.renov||0)):0;

 let h=vendasHojeHTML()+metaResgateHTML();
 h+=ehDono()? `<div class="grana">
  <div class="lbl">Faturamento total da Vant</div>
  <div class="big num">${brl(GRANA.total)}</div>
  <div class="sub num">${GRANA.pagamentos} pagamentos · ticket ${brl(GRANA.ticket)} · desde ${GRANA.desde}</div>
  <div class="gline">
    <div class="gcell"><div class="k">Últimos 7 dias</div><div class="v num">${brl(GRANA.d7)}</div><div class="n num">${GRANA.d7Pag} pagamentos</div></div>
    <div class="gcell perda"><div class="k">Recorrências não pagas</div><div class="v num">${brl(GRANA.naoPagas)}</div><div class="n num">${GRANA.naoPagasQtd} assinaturas paradas</div></div>
    <div class="gcell"><div class="k">Receita recorrente</div><div class="v num">${brl(GRANA.recorrente)}</div><div class="n num">${GRANA.recorrenteQtd} ativas</div></div>
    <div class="gcell"><div class="k">Renovações do mês</div><div class="v num">${GRANA.renovMes}</div><div class="n num">${brl(GRANA.renovMesValor)}</div></div>
  </div>
  <div class="spark" role="img" aria-label="Faturamento diário dos últimos 14 dias">
    ${GRANA.dias.map(([d,v],i)=>`<span class="b${i===GRANA.dias.length-1?" hoje":""}" style="height:${Math.max(2,v/maxD*100)}%" title="${d}: ${brl(v)}"></span>`).join("")}
  </div>
  <p class="fonte">Faturamento total conta assinatura nova + renovação. Receita recorrente é o fixo do mês.
  <b>${brl(GRANA.naoPagas)} são recorrências que deveriam estar entrando e não estão</b> — ${brl(GRANA.atraso)} em atraso (${GRANA.atrasoQtd}) e ${brl(GRANA.encerradas)} de quem parou (${GRANA.encerradasQtd}).<br>
  Lido da Hotmart pelo webhook, que <b>só começou a gravar em 24/08</b> — o histórico anterior entra quando a API da Hotmart for ligada.</p>
 </div>` : "";

 if(travados) h+=`<div class="alerta">
   <span class="ic"><svg width="19" height="19" viewBox="0 0 20 20" fill="none"><path d="M10 2.5 18.5 17h-17L10 2.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v3.6M10 14v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>
   <div><h3>${TRIAL_HIST.semContato} pessoas testaram a Vant e ninguém falou com elas</h3>
   <p>De ${TRIAL_HIST.total} testes, <b>${TRIAL_HIST.semContato} (82%) nunca receberam uma única mensagem</b>. ${travados} dessas ainda dá pra recuperar hoje.</p>
   <button class="cta" id="ir-travados">Ver quem está travado</button></div></div>`;

 h+=`<h2 class="sec">Seu dia</h2><div class="strip">
  <div class="stat"><div class="k">Meta de hoje</div><div class="v num">${contatosHoje()} / ${META.contatos}</div>
   <div class="meter"><i style="width:${Math.min(100,contatosHoje()/META.contatos*100)}%"></i></div>
   <div class="s">${contatosHoje()>=META.contatos?"Meta batida.":`Faltam ${META.contatos-contatosHoje()} contatos`}</div></div>
  <div class="stat"><div class="k">Vendas hoje</div><div class="v num">${vend} / ${META.vendas}</div>
   <div class="meter"><i style="width:${Math.min(100,vend/META.vendas*100)}%"></i></div>
   <div class="s">${VENDAS?`${VENDAS.novas} nova${VENDAS.novas===1?"":"s"} · ${VENDAS.renov} renovaç${VENDAS.renov===1?"ão":"ões"} (Hotmart)`:"aprovadas na Hotmart"}</div></div>
  <button class="stat" id="ver-renovam" style="border-color:var(--warn);text-align:left;cursor:pointer;font:inherit;color:inherit;background:inherit" aria-expanded="${S.verRenovam?"true":"false"}" aria-controls="lista-renovam"><div class="k" style="color:var(--warn)">Renova esta semana</div>
   <div class="v num" style="color:var(--warn)">${brl(renovam)}</div><div class="s">${queRenovam.length} cliente${queRenovam.length===1?"":"s"} · ${S.verRenovam?"toque pra esconder":"toque pra ver quem"}</div></button>
  <div class="stat" style="border-color:var(--bad)"><div class="k" style="color:var(--bad)">Sem contato</div>
   <div class="v num" style="color:var(--bad)">${travados}</div><div class="s">travados por falta de atividade</div></div>
 </div>
 ${S.verRenovam?listaRenovamHTML(queRenovam):""}
 <div class="box pad" style="margin-top:9px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
  <span style="font-size:22px">💬</span>
  <div style="flex:1;min-width:180px">
   <div style="font-size:10px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--faint)">WhatsApp hoje</div>
   <div style="font-size:22px;font-weight:700;letter-spacing:-.03em;color:var(--c2)" class="num">${msgs.enviadas} <span style="font-size:12px;font-weight:600;color:var(--dim)">enviadas</span> · ${msgs.respostas} <span style="font-size:12px;font-weight:600;color:var(--dim)">respostas</span></div>
  </div>
  <p style="flex:2;min-width:230px;margin:0;font-size:11.5px;color:var(--dim);line-height:1.5">
   Você falou com <b>${msgs.pessoas} pessoa${msgs.pessoas===1?"":"s"}</b> hoje. Cada mensagem sai pelo <b>seu WhatsApp normal</b>, com o texto já pronto —
   custo <b>R$ 0,00</b>. Quando alguém responder, registre aqui na ficha pra conversa ficar no CRM.</p>
 </div>`;

 if(!f){h+=`<div class="box" style="margin-top:14px"><div class="vazio"><strong>Fila zerada.</strong>Você falou com todo mundo que precisava hoje.</div></div>`;
  document.getElementById("p-hoje").innerHTML=h;ligarHoje(null);return;}

 const et=etapaDe(f),cor=E[f.e].cor,ini=f.n.split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase();
 const colNome=E[f.e].cols.find(c=>c[0]===et)?.[1]||et;
 const ats=atividades(f),fei=feitasDe(f),pronto=tudoFeito(f);

 h+=`<h2 class="sec">Fale com essa pessoa agora</h2><div class="fila"><div class="box">
  <div class="fh"><span class="blob" style="background:var(--${cor}s);color:var(--${cor})">${esc(ini)}</span>
   <div style="min-width:0;flex:1"><h3>${esc(f.n)}</h3>
    <div class="pills"><span class="pill p${cor.slice(1)}">${esc(E[f.e].nome)}</span>
     <span class="pill${et==="acabou"?" bad":""}">${esc(colNome)}</span>
     ${f.ref&&f.ref!=="—"?`<span class="pill">via ${esc(f.ref)}</span>`:""}
     ${f.tel?`<a class="pill" href="${linkZap(f)}" target="_blank" rel="noopener" style="color:var(--c2);border-color:var(--c2);text-decoration:none">WhatsApp ↗</a>`:`<span class="pill">zap ${esc(f.zap)}</span>`}
     ${travaDe(f)?`<span class="pill bad">travado ${travaDe(f)}d</span>`:`<span class="pill">${Math.round(f.d)}d aqui</span>`}</div></div>
   <button class="btn ghost" style="flex:none;align-self:flex-start" data-painel="${f.id}">Painel</button></div>
  <p class="porque"><span style="flex:none;color:var(--dim)">→</span><span><b>Por que esse agora:</b> ${f.porque}</span></p>
  ${descDe(f)?`<p class="porque"><span style="flex:none;color:var(--dim)">📝</span><span style="color:var(--ok)"><b>Sobre ele:</b> ${esc(descDe(f))}</span></p>`:""}
  ${sinaisHTML(f)}
  <div class="blk"><h4>Atividades — clique para ver a mensagem</h4>
   <div id="ativs">${ats.map((a,i)=>ativHTML(f,a,i,fei.includes(i))).join("")}</div>
   <p class="destrava${pronto?" ok":""}">${pronto
     ? "✓ Todas feitas. A ficha já pode avançar de etapa."
     : `Enquanto as atividades não forem feitas, <b>${esc(f.n.split(" ")[0])} não avança</b> — fica parado nessa coluna. Três dias parado e a ficha vai pro fim, em vermelho.`}</p>
   <button class="btn go block" style="margin-top:9px" data-avancar="${f.id}" ${pronto?"":"disabled"}>
     ${pronto?"Avançar de etapa →":"Faça as atividades para avançar"}</button></div>
  <div class="blk"><h4>Desfecho do contato</h4><div class="desf">
    <button class="btn win" data-fim="ganhou">Resolvido</button>
    <button class="btn" data-fim="respondeu">Respondeu</button>
    <button class="btn" data-fim="aguarda">Falei, sem resposta</button>
    <button class="btn lose" data-fim="perdido">Perdido</button>
    <button class="btn wide" data-fim="contato_errado" style="color:var(--warn);border-color:var(--warn)">📵 Número errado · WhatsApp não existe ou é de outra pessoa</button></div>
   <p class="nota">O desfecho alimenta sua <b>taxa de resposta</b> nas Métricas. "Número errado" tira a ficha da fila e a guarda em <b>Esteiras › Contato errado</b> até alguém corrigir o número.</p></div></div>
  <div class="lado">
   <div class="box pad"><h4 class="mini-h">Depois desse</h4>
    ${q.slice(S.pos+1,S.pos+7).map((x,i)=>`<button class="prox" data-painel="${x.id}">
      <span class="n num">${i+2}</span><span class="dot" style="background:var(--${E[x.e].cor})"></span>
      <span class="nm">${esc(x.n)}</span>${etiquetaDono(x)}<span class="n num" style="color:var(--faint);width:auto">${x.score}</span></button>`).join("")
      ||`<div style="font-size:12.5px;color:var(--faint)">É o último da fila.</div>`}</div>
   <div class="box pad"><h4 class="mini-h">Como a fila é montada</h4>
    <p style="font-size:12px;color:var(--dim);margin:0;line-height:1.5">Nota de <b>0 a 100</b> somando o <b>prazo</b>,
    o <b>dinheiro</b> e o <b>tempo parado</b>. Quem está no topo está lá porque perder ele hoje custa mais caro.</p></div>
  </div></div>`;

 document.getElementById("p-hoje").innerHTML=h;ligarHoje(f);
}

/* ===== CONVERSA (inbox do WhatsApp dentro do CRM) ===== */
function chatHTML(f){
 const c=convDe(f), j=janela(f), ats=atividades(f).filter(a=>a.m);
 return `
  ${c.length?`<div class="chat">${c.map(m=>`<div class="bal ${m.de==="eu"?"eu":"ele"}">${esc(m.t)}<span class="q">${esc(m.q)}${m.origem==="local"?" · só neste navegador":""}</span></div>`).join("")}</div>`
   :`<p class="nota" style="margin:0">Nenhuma conversa registrada ainda.</p>`}
  ${f.tel?`<div class="janela free">${j.free
    ? `✓ <b>${esc(f.n.split(" ")[0])} mandou a última mensagem</b> (${esc(j.quando)}) — está esperando você.`
    : `✓ Sai pelo <b>seu WhatsApp</b>, já com o texto. Custo <b>R$ 0,00</b>.`}
    <a href="${linkZap(f)}" target="_blank" rel="noopener" style="margin-left:6px;font-weight:700;color:inherit">Abrir conversa ↗</a></div>`
   :`<div class="janela pago">Essa ficha <b>não tem WhatsApp</b> no cadastro — não dá pra abrir a conversa.</div>`}
  <div class="envio">
    <input id="ch-in" placeholder="Escreva pro ${esc(f.n.split(" ")[0])}..." aria-label="Mensagem">
    <button class="btn go" id="ch-send"${f.tel?"":" disabled"}>Enviar no WhatsApp</button>
  </div>
  ${ats.length?`<div class="atalhos">${ats.map((a,i)=>`<button class="atalho" data-atalho="${i}">${esc(a.t)}</button>`).join("")}</div>`:""}
  <p class="nota">Atalhos preenchem o campo com a mensagem da atividade. <b>Enviar</b> abre o WhatsApp com o texto pronto, grava a mensagem aqui e marca a atividade.</p>
  <details class="resposta" style="margin-top:10px">
    <summary style="cursor:pointer;font-size:12.5px;font-weight:600;color:var(--ink)">${esc(f.n.split(" ")[0])} respondeu? Registre aqui</summary>
    <textarea id="ch-dele" class="txtarea" style="margin-top:8px" placeholder="Cole ou resuma o que ele disse..."></textarea>
    <div class="acoes"><button class="btn ghost" id="ch-dele-ok">Registrar resposta dele</button></div>
    <p class="nota">Isso é o que faz a conversa aparecer no CRM e conta como <b>resposta</b> nas suas métricas.</p>
  </details>`;
}
function ligarChat(root,f){
 const inp=root.querySelector("#ch-in"), snd=root.querySelector("#ch-send");
 const ch=root.querySelector(".chat"); if(ch) ch.scrollTop=ch.scrollHeight;
 if(!inp||!snd)return;
 const ats=atividades(f);
 const mandar=async()=>{
  const t=inp.value; if(!t.trim())return;
  if(!abrirZap(f,t.trim())) return;
  const idx=ats.findIndex(a=>a.m&&msgDe(f,a)===t.trim());
  if(idx>=0)marcar(f,idx,true);
  inp.value=""; await enviar(f,t);
  toast(idx>=0?"WhatsApp aberto · atividade marcada":"WhatsApp aberto · mensagem gravada"); render(); abrir(f.id);
 };
 snd.onclick=mandar;
 const dele=root.querySelector("#ch-dele"), deleOk=root.querySelector("#ch-dele-ok");
 if(dele&&deleOk) deleOk.onclick=async()=>{
  const t=dele.value; if(!t.trim()){toast("Escreva o que ele disse");return;}
  await gravarMsg(f,"ele",t); toast("Resposta registrada"); render(); abrir(f.id);
 };
 inp.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();mandar();}});
 root.querySelectorAll("[data-atalho]").forEach(b=>{
  b.onclick=()=>{const a=ats.filter(x=>x.m)[+b.dataset.atalho];
   inp.value=msgDe(f,a); inp.focus();};});
}

/* ===== SINAIS DO LEAD (o que o CRM sabe sobre ele) ===== */
function sinaisHTML(f){
 const T=temperatura(f), conv=convDe(f);
 const respondeu=conv.length&&conv[conv.length-1].de!=="eu";
 const quente=T&&T.n==="Pronto pra fechar";
 const kFim=f.fim?dias(f.fim):null;
 const sins=[];
 if(f.vendas!==undefined) sins.push({k:"Vendas no app",v:f.vendas,q:f.vendas>=10});
 if(f.faturou!==undefined) sins.push({k:"Faturou testando",v:brl(f.faturou),q:f.faturou>=100});
 if(kFim!==null) sins.push({k:"Teste acaba",v:kFim<=0?"hoje":kFim+"d",q:kFim<=1});
 if(f.pago) sins.push({k:f.anual?"Paga por ano":"Paga por mês",v:brl(f.pago),q:false});
 if(f.atrasado) sins.push({k:"Renovação",v:"atrasada",q:true});
 else if(f.renova) sins.push({k:"Renova em",v:dias(f.renova)+"d",q:dias(f.renova)<=3});
 sins.push({k:"Mensagens",v:conv.length||"—",q:false});
 sins.push({k:"Respondeu?",v:respondeu?"sim, e espera":conv.length?"não":"—",q:respondeu});
 return `<div class="blk"><h4>O que já sabemos dele</h4>
  <div class="sinais">${sins.map(s=>`<div class="sin${s.q?" q":""}"><div class="k">${s.k}</div><div class="v num">${s.v}</div></div>`).join("")}</div>
  ${T?`<div class="temp${quente?" q":T.cor==="warn"?" w":""}"><span class="e">${T.ic}</span>
    <span><b>${T.n}.</b> ${T.why}</span></div>`:""}
  ${respondeu?`<div class="temp q" style="margin-top:7px"><span class="e">💬</span>
    <span><b>Ele mandou a última mensagem.</b> Está esperando você desde ${esc(conv[conv.length-1].q)} — e responder dentro de 24h é de graça no WhatsApp oficial.</span></div>`:""}
 </div>`;
}

function ativHTML(f,a,i,on){
 const m=msgDe(f,a);
 return `<div class="ativ${on?" on":""}" data-ativ="${i}" data-open="0">
  <button class="ativ-h" data-toggle="${i}">
    <span class="cbox"><svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.4l2.4 2.4 4.6-5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    <span class="tt">${esc(a.t)}${a.editada?' <span class="pill" style="font-size:9px;padding:1px 6px;margin-left:4px">editada</span>':''}</span>
    <span class="cv"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
  </button>
  <div class="ativ-b" hidden>
    ${m?`<div class="msg">${esc(m)}</div>
       <div class="acoes">
         <button class="btn go" data-enviar="${i}"${f.tel?"":" disabled"}>Abrir no WhatsApp com a mensagem</button>
         <button class="btn ghost" data-copiar="${i}">Só copiar</button>
         <button class="btn ghost" data-editar="${i}" title="Muda o texto padrão desta atividade para todo mundo">✏️ Editar texto</button>
       </div>
       <p class="nota">${f.tel?"Abre o seu WhatsApp já com o texto. A atividade é marcada e a mensagem fica gravada aqui.":"Sem WhatsApp no cadastro — copie e mande por onde conseguir."}</p>
       <div class="msg-ed" data-editor="${i}" hidden>
         <input class="txtarea" style="min-height:0" data-ed-t="${i}" maxlength="120" value="${esc(a.t)}" placeholder="Título da atividade">
         <textarea class="txtarea" data-ed-m="${i}" rows="6" maxlength="2000" placeholder="Texto da mensagem">${esc(a.m)}</textarea>
         <p class="nota" style="margin:0">Use <b>{p}</b> pro primeiro nome do cliente, <b>{eu}</b> pro seu nome (sai “o Paulo”, “a Rayanne”…) e <b>{renova}</b> pra data da renovação. Vale pra <b>todas as fichas</b> nesta etapa, pra toda a equipe.</p>
         <div class="acoes"><button class="btn go" data-ed-ok="${i}">Salvar texto</button>
           ${a.editada?`<button class="btn ghost" data-ed-padrao="${i}">Voltar ao padrão</button>`:""}
           <button class="btn ghost" data-ed-nao="${i}">Cancelar</button></div>
       </div>`
      :`<div class="msg nota">${esc(a.nota||"Anote o resultado desta atividade.")}</div>
        <textarea class="txtarea" style="margin-top:9px" data-nota="${i}" placeholder="Escreva aqui...">${esc(notaDe(f,i))}</textarea>
        <div class="acoes"><button class="btn go" data-salvar="${i}">Salvar e marcar feita</button></div>`}
  </div></div>`;
}

function ligarAtividades(root,f){
 root.querySelectorAll("[data-toggle]").forEach(b=>{
  b.onclick=()=>{const w=b.closest(".ativ"),bd=w.querySelector(".ativ-b");
   const open=w.dataset.open==="1";w.dataset.open=open?"0":"1";bd.hidden=open;};});
 root.querySelectorAll("[data-copiar],[data-enviar]").forEach(b=>{
  b.onclick=async()=>{
   const i=+(b.dataset.copiar??b.dataset.enviar),a=atividades(f)[i],m=msgDe(f,a);
   if(b.dataset.enviar!==undefined){
     if(!abrirZap(f,m)) return;
     marcar(f,i,true); await enviar(f,m);
     toast("WhatsApp aberto · atividade marcada"); render();
     if(document.getElementById("drawer").dataset.on==="1")abrir(f.id);
   } else { try{await navigator.clipboard.writeText(m);}catch(e){} toast("Mensagem copiada"); }};});
 root.querySelectorAll("[data-editar]").forEach(b=>{
  b.onclick=()=>{const ed=root.querySelector(`[data-editor="${b.dataset.editar}"]`); ed.hidden=!ed.hidden; if(!ed.hidden) ed.querySelector("textarea").focus();};});
 root.querySelectorAll("[data-ed-nao]").forEach(b=>{b.onclick=()=>{root.querySelector(`[data-editor="${b.dataset.edNao}"]`).hidden=true;};});
 root.querySelectorAll("[data-ed-ok]").forEach(b=>{
  b.onclick=async()=>{
   const i=+b.dataset.edOk, t=root.querySelector(`[data-ed-t="${i}"]`).value.trim(), m=root.querySelector(`[data-ed-m="${i}"]`).value;
   if(!t){toast("Põe um título");return;} if(!m.trim()){toast("O texto não pode ficar vazio");return;}
   b.disabled=true;
   const {data,error}=await sb.rpc("crm_mensagem_salvar",{p_chave:chaveAtiv(f,i),p_titulo:t,p_texto:m});
   b.disabled=false; if(error){toast(error.message);return;}
   AJUSTES.mensagens=data||{}; aplicarAjustes(); toast("Texto salvo pra todo mundo"); render();
   if(document.getElementById("drawer").dataset.on==="1")abrir(f.id);};});
 root.querySelectorAll("[data-ed-padrao]").forEach(b=>{
  b.onclick=async()=>{
   if(!confirm("Voltar esta atividade pro texto padrão?")) return;
   const {data,error}=await sb.rpc("crm_mensagem_padrao",{p_chave:chaveAtiv(f,+b.dataset.edPadrao)});
   if(error){toast(error.message);return;}
   AJUSTES.mensagens=data||{}; aplicarAjustes(); toast("Texto padrão de volta"); render();
   if(document.getElementById("drawer").dataset.on==="1")abrir(f.id);};});
 root.querySelectorAll("[data-salvar]").forEach(b=>{
  b.onclick=()=>{const i=+b.dataset.salvar,ta=root.querySelector(`[data-nota="${i}"]`);
   void gravarEstado(f,{notas:{[String(i)]:ta?ta.value:""},feitas:feitasCom(f,i,true)});
   toast("Anotado · atividade marcada");render();
   if(document.getElementById("drawer").dataset.on==="1")abrir(f.id);};});
}

function ligarHoje(f){
 const bt=document.getElementById("ir-travados");
 if(bt)bt.onclick=()=>{const q=fila(),i=q.findIndex(x=>etapaDe(x)==="acabou");
  if(i>=0){S.pos=i;salvar();renderHoje();window.scrollTo({top:0,behavior:"smooth"});}};
 const vr=document.getElementById("ver-renovam");
 if(vr)vr.onclick=()=>{S.verRenovam=!S.verRenovam;renderHoje();};
 document.querySelectorAll("[data-painel]").forEach(b=>b.onclick=()=>abrir(+b.dataset.painel));
 document.querySelectorAll("[data-venda]").forEach(b=>b.onclick=()=>abrir(+b.dataset.venda,"conversa"));
 if(!f)return;
 ligarAtividades(document.getElementById("p-hoje"),f);
 const av=document.querySelector("[data-avancar]");
 if(av&&!av.disabled)av.onclick=()=>avancar(f);
 document.querySelectorAll("[data-fim]").forEach(b=>b.onclick=()=>{
  void gravarEstado(f,{fechado:b.dataset.fim,etapa_base:f.c});
  if(S.pos>=fila().length)S.pos=Math.max(0,fila().length-1);
  salvar();toast({ganhou:"Boa. Próximo.",respondeu:"Resposta registrada",aguarda:"Volta em 2 dias",perdido:"Marcado como perdido",contato_errado:"Guardado em Contato errado"}[b.dataset.fim]);
  render();});
}

/* ===== TELA ALERTAS =====
   O CRM cutuca o Yan quando entra: quem vaza se ninguem falar hoje. */
function alertas(){
 const A=[];
 fila().filter(f=>!contatoErrado(f)).forEach(f=>{
  const et=etapaDe(f), c=convDe(f);
  const esperando=c.length&&c[c.length-1].de!=="eu";
  const T=temperatura(f);
  if(esperando) A.push({p:1,ic:"💬",cor:"bad",f,
   tt:`${f.n} respondeu e está sem resposta`,
   ds:`Última mensagem dele em ${c[c.length-1].q}. A janela de 24h está aberta — responder agora não custa nada e é o contato com maior chance de virar venda.`});
  if(T&&T.n==="Pronto pra fechar") A.push({p:1,ic:"🔥",cor:"bad",f,
   tt:`${f.n} está pronto pra fechar`,
   ds:`Registrou ${f.vendas} vendas e ${brl(f.faturou)} dentro da Vant no teste. Não precisa convencer — mostre o número dele.`});
  if(f.fim&&dias(f.fim)<=1) A.push({p:1,ic:"⏳",cor:"bad",f,
   tt:`Teste do ${f.n.split(" ")[0]} ${dias(f.fim)<=0?"acaba hoje":"acaba amanhã"}`,
   ds:`Depois disso ele vira mais um dos 298 que testaram e ninguém procurou.`});
  if(et==="renova"&&dias(f.renova)<=3) A.push({p:2,ic:"💳",cor:"warn",f,
   tt:`${f.n} renova em ${dias(f.renova)} dias`,
   ds:`${brl(f.pago)} por ${f.anual?"ano":"mês"}. Se o cartão falhar sem aviso, vira inadimplente — e 85% de quem atrasa não volta.`});
  if(travaDe(f)>=1) A.push({p:2,ic:"🔒",cor:"warn",f,
   tt:`${f.n} travado há ${travaDe(f)} dia${travaDe(f)===1?"":"s"}`,
   ds:`A atividade da etapa não foi feita, então a ficha não avançou. Ele está parado esperando você.`});
  if(et==="acabou"&&!notaDe(f,0).trim()) A.push({p:3,ic:"❓",cor:"dim",f,
   tt:`${f.n} acabou sem motivo registrado`,
   ds:`Enquanto o motivo não for escrito, ele conta como lead sem contato nas métricas.`});
 });
 return A.sort((a,b)=>a.p-b.p);
}
function renderAlertas(){
 const A=alertas(), urg=A.filter(a=>a.p===1).length;
 const bd=document.getElementById("bd-d"), bm=document.getElementById("bd-m");
 [bd,bm].forEach(b=>{if(b){b.textContent=A.length;b.hidden=A.length===0;}});
 const el=document.getElementById("p-alertas"); if(!el)return;
 el.innerHTML=`
  <div class="alerta" style="margin-top:0"><span class="ic"><svg width="19" height="19" viewBox="0 0 20 20" fill="none"><path d="M10 2.5 18.5 17h-17L10 2.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v3.6M10 14v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>
   <div><h3>${A.length} coisa${A.length===1?"":"s"} precisam de você hoje</h3>
   <p>${urg} ${urg===1?"é urgente":"são urgentes"} — se ninguém falar com essas pessoas hoje, elas viram lead perdido.
   Este aviso aparece toda vez que você abre o CRM.</p></div></div>
  <h2 class="sec">Por ordem de urgência</h2>
  <div class="box pad">${A.length?A.slice(0,40).map((a,i)=>`
    <div class="alerta-l" style="cursor:default">
      <span class="al-ic" style="background:var(--${a.cor==="dim"?"panel2":a.cor+"-s"});">${a.ic}</span>
      <span class="tx"><span class="tt">${esc(a.tt)} ${etiquetaDono(a.f)}</span><span class="ds">${a.ds}</span>
       <span style="display:flex;gap:6px;flex-wrap:wrap;margin-top:7px">
        <button class="btn go" data-al="${i}" style="padding:7px 11px;font-size:12px">Abrir conversa</button>
        ${a.f.tel?`<button class="btn ghost" data-al-zap="${i}" style="padding:7px 11px;font-size:12px;color:var(--c2);border-color:var(--c2)">WhatsApp ↗</button>`:""}
       </span></span>
    </div>`).join("")
   :`<div class="vazio"><strong>Nada pendente.</strong>Ninguém está vazando agora.</div>`}
   ${A.length>40?`<div class="mais num" style="margin-top:8px">+ ${A.length-40} alertas depois destes — resolva os de cima primeiro</div>`:""}</div>
  <p class="nota">A regra: entra aqui quem <b>respondeu e está sem resposta</b>, quem <b>já mostrou que vale a pena</b>,
  quem <b>vence hoje ou amanhã</b>, quem está <b>parado há mais de um dia</b> na mesma etapa, e quem <b>acabou sem motivo escrito</b>.</p>

  <h2 class="sec">Como manter o custo em R$ 0,00</h2>
  <div class="box pad">
   <div class="alerta-l" style="cursor:default"><span class="al-ic" style="background:var(--c2s)">✓</span>
    <span class="tx"><span class="tt">Receber é sempre grátis</span>
    <span class="ds">A Meta não cobra por mensagem que chega. Ver tudo dentro do CRM custa zero, para sempre.</span></span></div>
   <div class="alerta-l" style="cursor:default"><span class="al-ic" style="background:var(--c2s)">✓</span>
    <span class="tx"><span class="tt">Responder em até 24h é grátis</span>
    <span class="ds">Quando o cliente fala, abre uma janela de 24 horas. Dentro dela você manda quantas mensagens quiser sem pagar nada — regra oficial da Meta desde 01/11/2024.</span></span></div>
   <div class="alerta-l" style="cursor:default"><span class="al-ic" style="background:var(--warn-s)">R$</span>
    <span class="tx"><span class="tt">Só custa quando você começa a conversa</span>
    <span class="ds">Fora da janela, iniciar exige um modelo aprovado: R$ 0,21 (utilidade) ou R$ 0,35 (marketing).</span></span></div>
   <div class="alerta-l" style="cursor:default"><span class="al-ic" style="background:var(--c1s)">💡</span>
    <span class="tx"><span class="tt">A saída: faça ele chamar primeiro</span>
    <span class="ds">Um botão <b>"Falar com o Yan"</b> dentro da Vant abre o WhatsApp já com a mensagem escrita. Quem clica manda a mensagem, e isso abre a janela grátis — sem você gastar um centavo. É o caminho de custo zero pros 298 que nunca foram atendidos.</span></span></div>
  </div>`;
 el.querySelectorAll("[data-al]").forEach(b=>b.onclick=()=>abrir(A[+b.dataset.al].f.id,"conversa"));
 el.querySelectorAll("[data-al-zap]").forEach(b=>b.onclick=async()=>{
   const f=A[+b.dataset.alZap].f, ats=atividades(f), fe=feitasDe(f);
   const i=ats.findIndex((a,k)=>a.m&&!fe.includes(k)); const a=i>=0?ats[i]:ats.find(x=>x.m);
   const m=a?msgDe(f,a):`Oi ${f.n.split(" ")[0]}, aqui é da Vant. Tudo bem?`;
   if(!abrirZap(f,m)) return;
   if(i>=0) marcar(f,i,true); await enviar(f,m); toast("WhatsApp aberto · registrado"); render();
 });
}

/* ===== TELA ESTEIRAS ===== */
function renderEsteiras(){
 let h=`<p class="nota" style="margin:0 0 12px">Clique em qualquer ficha para abrir o <b>painel completo da pessoa</b>.
 Para mudar de lugar, <b>pegue a ficha e solte em qualquer coluna</b>, até de outra esteira (no celular: segure a ficha meio segundo e arraste).
 No celular, arraste as colunas para o lado.</p>${filtroDonos()}`;
 // a campanha de Upgrade Pro vem primeiro (é o foco do comercial agora)
 for(const [k,def] of Object.entries(E).filter(([k])=>esteiraVisivel(k)).sort(([a],[b])=>((b==="upgrade")*2+(b==="resgate"))-((a==="upgrade")*2+(a==="resgate")))){
  const total=def.cols.reduce((s,[c])=>s+(QTD[k+"/"+c]||0),0);
  h+=`<div class="box" style="margin-bottom:14px">
   <div class="est-head"><span class="dot" style="background:var(--${def.cor});width:9px;height:9px"></span>
    <h3>${def.nome}</h3><span class="c num">${total} fichas</span>
    <p style="width:100%;margin:2px 0 0;font-size:11.5px;color:var(--dim)">${def.desc}</p>${k==="upgrade"?resumoUpgrade():k==="resgate"?resumoResgate()+metaResgateHTML():""}</div>
   <div class="cols" style="--n:${def.cols.length}">
   ${def.cols.map(([c,titulo])=>{
     const qtd=QTD[k+"/"+c]||0,morto=(c==="acabou");
     const am=FICHAS.filter(x=>x.e===k&&etapaDe(x)===c&&!escondida(x)&&passaDono(x));
     // o número da coluna é o que está À MOSTRA; quem já foi atendido hoje (volta amanhã / em 2 dias) ou
     // foi resolvido/perdido fica fora da conta e aparece como "em espera" (Rick, 23/10)
     const espera=Math.max(0,qtd-am.length);
     return `<div class="col" data-drop="${k}/${c}"><div class="col-h"><span class="t"${morto?' style="color:var(--bad)"':''}>${esc(titulo)}</span><span class="q num" title="${espera?espera+" já atendida(s): voltam sozinhas":""}">${am.length}${espera?`<small style="color:var(--faint);font-weight:500"> +${espera}</small>`:""}</span></div>
      <div class="col-lista">${am.map(x=>{
        const semMotivo=etapaDe(x)==="acabou"&&!notaDe(x,0).trim();
        return `<button class="chip${morto?" morto":""}" style="border-left-color:var(--${morto?"bad":def.cor})" data-painel="${x.id}" data-arrasta="${x.id}">
         <div class="nm-l"><span class="nm">${esc(x.n)}</span>${etiquetaDono(x)}</div>
         <div class="sb${travaDe(x)||semMotivo||(ehMovida(k)&&x.d>=1&&!MOVIDAS[k].fim.includes(c))?" bad":""}">${semMotivo?"sem motivo · conta como sem contato"
           :travaDe(x)?`travado ${travaDe(x)}d`:`${Math.round(x.d)}d nessa coluna`}${k==="upgrade"?upgradeInfo(x):k==="resgate"?resgateInfo(x):""}</div>${descDe(x)?`<div class="ds">${esc(descDe(x))}</div>`:""}</button>`;}).join("")}
      </div>
      ${am.length===0?`<div class="mais">${espera?`${espera} em espera · já falou, volta sozinha`:"vazia"}</div>`:""}</div>`;}).join("")}
   </div></div>`;}
 const errados=FICHAS.filter(contatoErrado);
 h+=`<div class="box" style="margin-bottom:14px;border-color:var(--warn)">
   <div class="est-head"><span class="dot" style="background:var(--warn);width:9px;height:9px"></span>
    <h3>Contato errado</h3><span class="c num">${errados.length} ficha${errados.length===1?"":"s"}</span>
    <p style="width:100%;margin:2px 0 0;font-size:11.5px;color:var(--dim)">WhatsApp que não existe ou é de outra pessoa. Ficam fora da fila e dos alertas. Corrigir o número devolve a ficha pra esteira de origem, na mesma etapa.</p></div>
   <div class="col" style="padding:10px 12px">${errados.length?errados.map(x=>`<div class="chip" style="border-left-color:var(--warn);display:flex;gap:8px;align-items:center;cursor:default">
      <div style="flex:1;min-width:0"><div class="nm">${esc(x.n)}</div><div class="sb">${esc(E[x.e].nome)} · zap ${esc(x.zap)} · ${esc(x.ref||"—")}</div></div>
      <button class="btn go" data-zap-fix="${x.id}" style="padding:6px 10px;font-size:11.5px">Corrigir número</button>
      <button class="btn ghost" data-painel="${x.id}" style="padding:6px 10px;font-size:11.5px">Painel</button></div>`).join("")
    :`<div class="mais">nenhuma — bom sinal</div>`}</div></div>`;
 document.getElementById("p-esteiras").innerHTML=h;
 document.querySelectorAll("#p-esteiras [data-filtro-dono]").forEach(b=>b.onclick=()=>{
   FILTRO_DONO=b.dataset.filtroDono; try{localStorage.setItem("crm_filtro_dono",FILTRO_DONO);}catch(_){}
   renderEsteiras(); });
 document.querySelectorAll("#p-esteiras [data-zap-fix]").forEach(b=>b.onclick=()=>corrigirZap(byId(+b.dataset.zapFix)));
 document.querySelectorAll("#p-esteiras [data-painel]").forEach(b=>b.onclick=()=>{ if(ARRASTO.acabou) return; abrir(+b.dataset.painel); });
 document.querySelectorAll("#p-esteiras [data-arrasta]").forEach(ligarArrasto);
 document.querySelectorAll("#p-esteiras [data-coluna]").forEach(b=>b.onclick=()=>{
   const [k,c]=b.dataset.coluna.split("/"); const titulo=(E[k].cols.find(x=>x[0]===c)||[c,c])[1];
   const lista=FICHAS.filter(x=>x.e===k&&etapaDe(x)===c&&!escondida(x));
   abrirLista(titulo, `${lista.length} pessoas nesta coluna · por prioridade`, lista, lista.length);
 });
}

/* ===== ARRASTAR FICHA (Rick, 11/10): pega a ficha e solta em qualquer coluna, de qualquer esteira =====
   Mouse: começa a arrastar depois de 6px. Toque: segura 450ms (pra não brigar com a rolagem).
   Perto da borda, a tela rola sozinha. Soltar fora de uma coluna = nada muda. */
const ARRASTO={f:null,el:null,fantasma:null,alvo:null,acabou:false,t:null,x0:0,y0:0,pid:null,rolar:null};
function moverArrastando(f,k,c){
 const destino=E[k]?.cols.find(x=>x[0]===c); if(!destino) return;
 if(f.e===k&&etapaDe(f)===c) return;
 if(ehMovida(k)||ehMovida(f.e)){
   if(k!==f.e){ toast(`A esteira ${E[ehMovida(f.e)?f.e:k].nome} não troca com as outras.`); return; }
   void moverUpgrade(f,c,false); return;
 }
 if(k==="trial"&&c==="assinou"){            // mesma regra do botão: Assinou entra sozinho em Pagantes
   void gravarEstado(f,{esteira:"pagante",etapa:"novo",etapa_base:f.c}); f.e="pagante";
   toast(f.n.split(" ")[0]+" assinou · foi para Já pagantes");
 } else {
   const patch={etapa:c,etapa_base:f.c}; if(k!==f.e) patch.esteira=k;
   void gravarEstado(f,patch); f.e=k;
   toast(f.n.split(" ")[0]+" → "+E[k].nome+" · "+destino[1]);
 }
 QTD={}; for(const x of FICHAS){ const q=x.e+"/"+etapaDe(x); QTD[q]=(QTD[q]||0)+1; }
 render();
}
function alvoEm(x,y){
 if(ARRASTO.fantasma) ARRASTO.fantasma.style.display="none";
 const el=document.elementFromPoint(x,y);
 if(ARRASTO.fantasma) ARRASTO.fantasma.style.display="";
 return el?el.closest("#p-esteiras [data-drop]"):null;
}
function rolarPerto(x,y){
 const m=60, vy=y<m?-12:(y>innerHeight-m?12:0);
 if(vy) scrollBy(0,vy);
 // a faixa de colunas na altura do dedo (mesmo com o dedo já fora dela, na borda da tela)
 const cols=[...document.querySelectorAll("#p-esteiras .cols")].find(c=>{const r=c.getBoundingClientRect();return y>=r.top&&y<=r.bottom;});
 if(cols){ const r=cols.getBoundingClientRect(); const vx=x<r.left+m?-14:(x>r.right-m?14:0); if(vx) cols.scrollLeft+=vx; }
}
function comecarArrasto(x,y){
 const el=ARRASTO.el, r=el.getBoundingClientRect();
 const g=el.cloneNode(true); g.removeAttribute("data-painel"); g.removeAttribute("data-arrasta");
 Object.assign(g.style,{position:"fixed",left:r.left+"px",top:r.top+"px",width:r.width+"px",zIndex:9999,
   pointerEvents:"none",opacity:".92",transform:"rotate(2deg) scale(1.03)",boxShadow:"0 10px 28px rgba(0,0,0,.45)",transition:"none"});
 g.dataset.dx=String(x-r.left); g.dataset.dy=String(y-r.top);
 document.body.appendChild(g); ARRASTO.fantasma=g;
 el.classList.add("arrastando"); document.body.classList.add("arrastando-ficha");
 if(navigator.vibrate) try{navigator.vibrate(15);}catch(e){}
}
function moverFantasma(x,y){
 const g=ARRASTO.fantasma; if(!g) return;
 g.style.left=(x-(+g.dataset.dx))+"px"; g.style.top=(y-(+g.dataset.dy))+"px";
 const alvo=alvoEm(x,y);
 if(alvo!==ARRASTO.alvo){ ARRASTO.alvo?.classList.remove("alvo"); alvo?.classList.add("alvo"); ARRASTO.alvo=alvo; }
 clearInterval(ARRASTO.rolar); ARRASTO.rolar=setInterval(()=>rolarPerto(x,y),30);
}
function limparArrasto(){
 clearTimeout(ARRASTO.t); clearInterval(ARRASTO.rolar);
 ARRASTO.fantasma?.remove(); ARRASTO.alvo?.classList.remove("alvo"); ARRASTO.el?.classList.remove("arrastando");
 document.body.classList.remove("arrastando-ficha");
 Object.assign(ARRASTO,{f:null,el:null,fantasma:null,alvo:null,t:null,pid:null,rolar:null});
}
function ligarArrasto(el){
 el.addEventListener("contextmenu",e=>{ if(ARRASTO.el) e.preventDefault(); });
 el.addEventListener("pointerdown",e=>{
  if(e.button!==0||ARRASTO.el) return;
  const f=byId(+el.dataset.arrasta); if(!f) return;
  Object.assign(ARRASTO,{f,el,x0:e.clientX,y0:e.clientY,pid:e.pointerId,acabou:false});
  if(e.pointerType!=="mouse"){
    ARRASTO.t=setTimeout(()=>{ if(ARRASTO.el===el){ try{el.setPointerCapture(e.pointerId);}catch(_){} comecarArrasto(ARRASTO.x0,ARRASTO.y0); } },450);
  }
 });
 el.addEventListener("pointermove",e=>{
  if(ARRASTO.el!==el||e.pointerId!==ARRASTO.pid) return;
  const longe=Math.hypot(e.clientX-ARRASTO.x0,e.clientY-ARRASTO.y0);
  if(!ARRASTO.fantasma){
    if(e.pointerType!=="mouse"){ if(longe>10) limparArrasto(); else { ARRASTO.x0=e.clientX; ARRASTO.y0=e.clientY; } return; }  // rolou: não é arrasto
    if(longe<6) return;
    try{el.setPointerCapture(e.pointerId);}catch(_){}
    comecarArrasto(ARRASTO.x0,ARRASTO.y0);
  }
  e.preventDefault(); moverFantasma(e.clientX,e.clientY);
 });
 el.addEventListener("touchmove",e=>{ if(ARRASTO.fantasma) e.preventDefault(); },{passive:false});
 const soltar=e=>{
  if(ARRASTO.el!==el) return;
  const arrastou=!!ARRASTO.fantasma, f=ARRASTO.f;
  const alvo=arrastou&&e.type==="pointerup"?alvoEm(e.clientX,e.clientY):null;
  limparArrasto();
  if(!arrastou) return;
  ARRASTO.acabou=true; setTimeout(()=>{ARRASTO.acabou=false;},0);   // o click que vem depois não abre o painel
  if(alvo){ const [k,c]=alvo.dataset.drop.split("/"); moverArrastando(f,k,c); }
 };
 el.addEventListener("pointerup",soltar);
 el.addEventListener("pointercancel",soltar);
}

/* ===== UPGRADE PRO: o que aparece no cartão e o resumo pro Rick analisar o comercial ===== */
/* há quantos dias assina (crm_funil faz.assina_desde = 1ª assinatura, "DD/MM/AAAA") e
   quantas mensalidades já pagou (Hotmart) — Rick, 23/10: vender o Pro a partir do 2º mês */
function tempoAssinante(x){
 const m=String((x.faz||{}).assina_desde||"").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
 const d=m?Math.max(0,Math.floor((HOJE-new Date(+m[3],+m[2]-1,+m[1]))/86400000)):null;
 const n=+((x.hot||{}).recorrencia)||0;
 return {dias:d, mensalidades:n};
}
function upgradeInfo(x){
 const fz=x.faz||{}, mes=Math.max(+fz.mes||0,+fz.mes_passado||0);
 const origem=x.parceiro||(x.ref&&x.ref!=="—"?x.ref:"");
 const t=tempoAssinante(x);
 const tempo=t.dias!=null?`<b style="color:var(--ink)">${t.dias}d na Vant</b>${t.mensalidades?` · ${t.mensalidades}ª mens.`:""}<br>`:"";
 return `<br>${tempo}${mes>0?`faz ${brl(Math.round(mes)).replace(/,00$/,"")}/mês`:"sem venda no mês"}${origem?` · ${esc(origem)}`:""}`;
}
function resgateInfo(x){
 const origem=x.parceiro||(x.ref&&x.ref!=="—"?x.ref:"");
 const fim=x.fim?`teste acabou ${String(x.fim).slice(8,10)}/${String(x.fim).slice(5,7)}`:"";
 return fim||origem?`<br>${esc(fim)}${fim&&origem?" · ":""}${origem?esc(origem):""}`:"";
}
function resumoResgate(){
 const t=FICHAS.filter(f=>f.e==="resgate");
 const col=c=>t.filter(f=>etapaDe(f)===c).length;
 const abertos=t.filter(f=>!MOVIDAS.resgate.fim.includes(etapaDe(f)));
 const parados=abertos.filter(f=>f.d>=1).length;
 const fez=col("assinou");
 return `<div class="est-resumo">
  <span><b>${t.length}</b> na lista</span>
  <span>em contato: <b>${abertos.length}</b></span>
  <span>assinaram: <b>${fez}</b> (${t.length?Math.round(fez/t.length*100):0}%)</span>
  <span>não assinaram: <b>${col("nao_assinou")}</b></span>
  <span>na dúvida: <b>${col("duvida")}</b></span>
  <span${parados?' style="border-color:var(--warn);color:var(--warn)"':""}>parados +1 dia: <b>${parados}</b></span>
 </div>`;
}
function resumoUpgrade(){
 const t=FICHAS.filter(f=>f.e==="upgrade");
 const col=c=>t.filter(f=>etapaDe(f)===c).length;
 const fez=col("renovou"), nao=col("nao_renovou"), fechados=fez+nao;
 const abertos=t.filter(f=>!["renovou","nao_renovou"].includes(etapaDe(f)));
 const parados=abertos.filter(f=>f.d>=1).length;
 const conv=t.length?Math.round(fez/t.length*100):0;
 const recorrente=t.filter(f=>etapaDe(f)==="renovou").reduce((s,f)=>s+(+f.pago||0),0);
 return `<div class="est-resumo">
  <span><b>${t.length}</b> assinantes na campanha</span>
  <span>em contato: <b>${abertos.length}</b></span>
  <span>fizeram upgrade: <b>${fez}</b> (${conv}%)</span>
  <span>não fizeram: <b>${nao}</b></span>
  <span>na dúvida: <b>${col("duvida")}</b></span>
  <span${parados?' style="border-color:var(--warn);color:var(--warn)"':""}>parados +1 dia: <b>${parados}</b></span>
  ${fechados?`<span>decididos: <b>${fechados}</b></span>`:""}${recorrente?`<span>pagavam: <b>${brl(recorrente)}</b>/mês</span>`:""}
 </div>`;
}

/* ===== CONTATO ERRADO: corrigir o WhatsApp (conta ou lead) ===== */
async function corrigirZap(f){
 const atual=f.tel?f.tel.replace(/^55/,""):"";
 const z=prompt("WhatsApp certo de "+f.n+" (DDD + número):", atual); if(z===null) return false;
 const {data,error}=await sb.rpc("crm_cartao_whatsapp",{p_cartao:f.cartaoId,p_whatsapp:z});
 if(error){toast(error.message);return false;}
 toast("Número corrigido: "+zapFmt(data.whatsapp));
 await atualizar(true);          // recarrega as esteiras com o telefone novo e tira de "contato errado"
 return true;
}
async function marcarErrado(f){
 if(!confirm("Marcar o WhatsApp de "+f.n+" como errado? A ficha sai da fila e fica em Esteiras › Contato errado até alguém corrigir.")) return;
 await gravarEstado(f,{fechado:"contato_errado",etapa_base:f.c});
 toast("Guardado em Contato errado"); fechar(); render();
}

/* ===== PAINEL DA PESSOA ===== */
/* Responsável pela ficha (22/10/2026). Trial no 3º dia: "Passar pro closer" (um pra cada).
   Quem vê tudo (admin sem esteiras fixas) pode passar pra qualquer closer. */
function secaoDono(f,et){
  const dono=donoDe(f), closers=EQUIPE.filter(p=>p.closer);
  const podeDistribuir=f.e==="trial"&&et==="dia3"&&!MEU.closer;
  const podeEscolher=!minhaVisao()&&closers.length>0;
  if(!dono&&!podeDistribuir&&!podeEscolher) return "";
  const foto=p=>p&&/^https:\/\//.test(p.foto||"")?`<img src="${esc(p.foto)}" alt="" style="width:22px;height:22px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:6px">`:"";
  return `<div class="dr-sec"><h4>Responsável</h4>
    <div class="kv"><span class="k">Com quem está</span><span class="v">${dono?foto(dono)+esc(dono.nome):"ninguém ainda"}</span></div>
    ${podeDistribuir?`<button class="btn go block" id="dr-dist" style="margin-top:8px">Passar pro closer ${dono?"(trocar)":""} →</button>
      <p class="nota" style="margin:6px 0 0">Vai um pra cada closer, por ordem. A ficha some da sua fila e aparece pra ele.</p>`:""}
    ${podeEscolher?`<div class="mover" style="margin-top:8px">${closers.map(p=>`<button class="mv" data-dono="${esc(p.user_id)}" ${p.user_id===f.resp?"disabled":""}>${foto(p)}${esc(p.nome)}</button>`).join("")}</div>`:""}
  </div>`;
}
async function passarFicha(f,para){
  const {data,error}=await sb.rpc("crm_distribuir",para?{p_cartao:f.cartaoId,p_para:para}:{p_cartao:f.cartaoId});
  if(error){ toast("Não deu pra passar: "+error.message); return; }
  f.resp=data&&data.para||null;
  const x=FICHAS.find(y=>y.cartaoId===f.cartaoId); if(x) x.resp=f.resp;
  toast(f.n.split(" ")[0]+" agora está com "+((data&&data.nome)||"o closer"));
  if(minhaVisao()&&!visivelPraMim(f)){ fechar(); FICHAS=FICHAS.filter(visivelPraMim); F=F.filter(visivelPraMim);
    QTD={}; for(const y of FICHAS){ const q=y.e+"/"+etapaDe(y); QTD[q]=(QTD[q]||0)+1; } render(); }
  else abrir(f.id);
}
function ligarDono(f){
  const b=document.getElementById("dr-dist"); if(b) b.onclick=()=>{ b.disabled=true; void passarFicha(f,null); };
  document.querySelectorAll("#drawer [data-dono]").forEach(x=>x.onclick=()=>void passarFicha(f,x.dataset.dono));
}
/* ===== RESULTADOS DO LEAD (20/12/2026, Rick) =====
   O que o vendedor fez dentro da VANT: por mês, por dia, em quantas horas, e se ele só usou o
   Modo Foco (DEFCON) ou também foi ao Ranking. Vem de crm_lead_resultados, uma chamada por
   ficha aberta. O bloco "puras" não toca em tela nem em banco: os testes rodam ele direto. */
// <resultados>
const RES_MESES=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const RES_SEMANA=["dom","seg","ter","qua","qui","sex","sáb"];
/* a tela do Ranking só passou a registrar quem abre em 07/10/2026 */
const RES_RANKING_DESDE="2026-10-07";
function resHoras(min){ min=Math.round(+min||0); if(min<=0) return "—";
 const h=Math.floor(min/60), m=min%60; return h?h+"h"+String(m).padStart(2,"0"):m+"min"; }
/* R$ por hora só com pelo menos 15 min medidos: menos que isso dá número absurdo */
function resPorHora(vendido,min){ vendido=+vendido||0; min=+min||0; return vendido>0&&min>=15?Math.round(vendido/(min/60)*100)/100:null; }
function resMes(m){ const t=String(m||""); const i=+t.slice(5,7)-1; return RES_MESES[i]?RES_MESES[i]+"/"+t.slice(2,4):"—"; }
function resDia(d){ const t=String(d||""); if(!/^\d{4}-\d{2}-\d{2}/.test(t)) return "—";
 const dt=new Date(Date.UTC(+t.slice(0,4),+t.slice(5,7)-1,+t.slice(8,10)));
 return RES_SEMANA[dt.getUTCDay()]+" "+t.slice(8,10)+"/"+t.slice(5,7); }
function resDiasEntre(a,b){ const u=t=>Date.UTC(+t.slice(0,4),+t.slice(5,7)-1,+t.slice(8,10));
 if(!/^\d{4}-\d{2}-\d{2}/.test(String(a||""))||!/^\d{4}-\d{2}-\d{2}/.test(String(b||""))) return null;
 return Math.round((u(String(b))-u(String(a)))/864e5); }
function resHa(n){ return n===null?"":n<=0?"hoje":n===1?"ontem":"há "+n+" dias"; }
/* Em uma frase: ele só usou o Foco, ou também foi ao Ranking? */
function resUso(r){
 const g=(r&&r.geral)||{}, k=(r&&r.ranking)||{};
 const foco=+g.dias_foco||0, venda=+g.dias_venda||0, abriu=k.abriu_em||null, pos=+k.mes_posicao||0;
 const dd=t=>String(t).slice(8,10)+"/"+String(t).slice(5,7);
 const lugar=pos?(abriu?" Está em <b>"+pos+"º</b> no ranking deste mês.":" Está em <b>"+pos+"º</b> no ranking deste mês e ainda não viu."):"";
 const oculto=k.oculto?" Escolheu não aparecer no ranking.":"";
 if(!foco&&!venda) return {tipo:"nada",cor:"",ic:"❄️",titulo:"Nunca vendeu pela VANT.",
   texto:(abriu?"Abriu o Ranking em "+dd(abriu)+", mas não":"Não")+" fez nenhum Modo Foco nem lançou venda."+oculto};
 if(!abriu&&g.ultimo&&String(g.ultimo)<RES_RANKING_DESDE) return {tipo:"sem_registro",cor:"",ic:"🕓",titulo:"Usou o Modo Foco em "+foco+" dia"+(foco===1?"":"s")+".",
   texto:"Parou antes de 07/10, quando a VANT ainda não registrava quem abria o Ranking — não dá pra saber se ele viu."+oculto};
 if(foco&&!abriu) return {tipo:"so_foco",cor:"w",ic:"🎯",titulo:"Só usou o Modo Foco (DEFCON).",
   texto:"Fez <b>"+foco+" dia"+(foco===1?"":"s")+"</b> de Foco e <b>nunca abriu o Ranking</b>."+lugar+oculto};
 if(foco&&abriu) return {tipo:"foco_ranking",cor:"",ic:"🏆",titulo:"Usou o Foco e já viu o Ranking.",
   texto:"Fez <b>"+foco+" dia"+(foco===1?"":"s")+"</b> de Foco e abriu o Ranking em "+dd(abriu)+"."+lugar+oculto};
 return {tipo:"sem_foco",cor:"w",ic:"✍️",titulo:"Lançou venda sem o Modo Foco.",
   texto:"Registrou venda em <b>"+venda+" dia"+(venda===1?"":"s")+"</b> e nunca iniciou um Foco"+(abriu?"; abriu o Ranking em "+dd(abriu)+".":" nem abriu o Ranking.")+lugar+oculto};
}
function resultadosHTML(r){
 if(!r||r.conta===false) return '<p class="nota" style="margin:0">Ainda não criou conta na VANT — não tem resultado pra mostrar.</p>';
 const g=r.geral||{}, k=r.ranking||{}, u=resUso(r);
 const meses=r.meses||[], dias=r.dias||[];
 const medV=meses.reduce((s,m)=>s+(+m.vendido_medido||0),0), medM=meses.reduce((s,m)=>s+(+m.minutos_medidos||0),0);
 const ph=resPorHora(medV,medM), ha=resDiasEntre(g.ultimo,r.hoje);
 const cel=v=>v===null?"—":brl(v);
 const banner='<div class="temp'+(u.cor?" "+u.cor:"")+'" style="margin-top:0"><span class="e">'+u.ic+'</span><span><b>'+u.titulo+'</b> '+u.texto+'</span></div>';
 if(u.tipo==="nada") return banner;
 const tiles=[["Vendeu no total",brl(g.vendido)],["Dias de venda",+g.dias_venda||0],["Horas na rua",resHoras(g.minutos)],["Por hora",ph===null?"—":brl(ph)]]
   .map(t=>'<div class="sin"><div class="k">'+t[0]+'</div><div class="v num">'+t[1]+'</div></div>').join("");
 const linhaM=m=>'<tr><td>'+resMes(m.mes)+'</td><td class="num">'+brl(m.vendido)+'</td><td class="num">'+(+m.dias_venda||0)+'</td><td class="num">'+resHoras(m.minutos)+'</td><td class="num">'+cel(resPorHora(m.vendido_medido,m.minutos_medidos))+'</td></tr>';
 const linhaD=d=>'<tr><td>'+resDia(d.dia)+(d.foco?"":' <span class="res-sem" title="Lançou a venda sem iniciar o Modo Foco">sem Foco</span>')+'</td><td class="num">'+brl(d.vendido)+'</td><td class="num">'+resHoras(d.minutos)+'</td><td class="num">'+cel(resPorHora(d.vendido,d.minutos))+'</td></tr>';
 return banner
  +'<div class="sinais" style="margin-top:9px;grid-template-columns:1fr 1fr">'+tiles+'</div>'
  +'<div class="kv" style="margin-top:6px"><span class="k">Último dia de uso</span><span class="v">'+(g.ultimo?esc(dbr(g.ultimo))+" · "+resHa(ha):"—")+'</span></div>'
  +'<div class="kv"><span class="k">Ranking deste mês</span><span class="v">'+(k.mes_posicao?(+k.mes_posicao)+"º · "+brl(k.mes_valor):"não pontuou")+'</span></div>'
  +(meses.length?'<p class="res-t">Por mês</p><table class="res"><thead><tr><th>Mês</th><th>Vendeu</th><th>Dias</th><th>Horas</th><th>Por hora</th></tr></thead><tbody>'+meses.map(linhaM).join("")+'</tbody></table>':"")
  +(dias.length?'<p class="res-t">Por dia · últimos '+dias.length+' dia'+(dias.length===1?"":"s")+' de trabalho</p><table class="res"><thead><tr><th>Dia</th><th>Vendeu</th><th>Horas</th><th>Por hora</th></tr></thead><tbody>'+dias.map(linhaD).join("")+'</tbody></table>':"")
  +'<p class="nota" style="margin:9px 0 0">Vendeu = o que ele lançou no dia (o que caiu + o que ficou pra cair). Horas = tempo de Modo Foco. Por hora só conta dia com os dois.</p>';
}
// </resultados>
/* uma chamada por ficha aberta; guarda 5 min pra não repetir ao reabrir */
const RES={};
async function carregarResultados(f){
 const alvo=document.getElementById("dr-res"); if(!alvo) return;
 const c=RES[f.cartaoId];
 if(c&&Date.now()-c.em<5*60e3){ alvo.innerHTML=resultadosHTML(c.dados); return; }
 const {data,error}=await sb.rpc("crm_lead_resultados",{p_cartao:f.cartaoId});
 const agora=document.getElementById("dr-res");
 if(!agora||agora.dataset.cartao!==String(f.cartaoId)) return;   // já abriu outra ficha enquanto carregava
 if(error){ agora.innerHTML='<p class="nota" style="margin:0">Não consegui carregar os resultados agora.</p><button class="btn ghost" id="dr-res-de-novo" style="margin-top:7px;padding:4px 10px;font-size:11.5px">Tentar de novo</button>';
  document.getElementById("dr-res-de-novo").onclick=()=>{agora.innerHTML='<p class="nota" style="margin:0">Carregando…</p>';void carregarResultados(f);}; return; }
 RES[f.cartaoId]={em:Date.now(),dados:data}; agora.innerHTML=resultadosHTML(data);
}

function abrir(id,foco){
 const f=byId(id);if(!f)return;
 const dr=document.getElementById("drawer"),veu=document.getElementById("veu");
 const et=etapaDe(f),def=E[f.e],cols=def.cols,idx=cols.findIndex(c=>c[0]===et);
 const ats=atividades(f),fei=feitasDe(f),pronto=tudoFeito(f);
 const ini=f.n.split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase();
 const semMotivo=et==="acabou"&&!notaDe(f,0).trim();

 dr.innerHTML=`
  <div class="dr-head">
   <span class="blob" style="background:var(--${def.cor}s);color:var(--${def.cor})">${esc(ini)}</span>
   <div style="min-width:0"><h3>${esc(f.n)}</h3>
    <div class="pills"><span class="pill p${def.cor.slice(1)}">${esc(def.nome)}</span>
     <span class="pill${et==="acabou"?" bad":""}">${esc(cols[idx]?.[1]||et)}</span>${f.atrasado?`<span class="pill bad">Pagamento atrasado</span>`:""}</div></div>
   <button class="fechar" id="dr-x" aria-label="Fechar"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
  </div>
  <div class="dr-body">
   ${foco==="conversa"?`<div class="dr-sec" style="border-color:var(--c2)"><h4 style="color:var(--c2)">Conversa no WhatsApp</h4>${chatHTML(f)}</div>`:""}
   ${contatoErrado(f)?`<div class="dr-sec" style="background:var(--warn-s);border-color:var(--warn)"><h4 style="color:var(--warn)">📵 Número errado</h4>
     <p style="margin:0 0 8px;font-size:12.5px;line-height:1.5">Essa ficha está fora da fila porque o WhatsApp não bate. Corrija o número pra ela voltar.</p>
     <button class="btn go" id="dr-zap-fix">Corrigir WhatsApp</button></div>`:""}
   ${secaoDono(f,et)}
   <div class="dr-sec"><h4>Dados</h4>
    <div class="kv"><span class="k">WhatsApp</span><span class="v">${f.tel?`<a href="${linkZap(f)}" target="_blank" rel="noopener" style="color:var(--c2);font-weight:700">+${f.tel.slice(0,2)} ${f.tel.slice(2,4)} ${f.tel.slice(4)} ↗</a>`:esc(f.zap)}
      <button class="btn ghost" id="dr-zap-edit" style="padding:3px 8px;font-size:11px;margin-left:6px">corrigir</button>${contatoErrado(f)?"":`<button class="btn ghost" id="dr-zap-errado" style="padding:3px 8px;font-size:11px;margin-left:4px;color:var(--warn)">nº errado</button>`}</span></div>
    <div class="kv"><span class="k">Origem</span><span class="v">${esc(f.parceiro?`${f.parceiro} (${f.ref})`:(f.ref||"—"))}</span></div>
    ${f.e==="upgrade"&&f.faz?`<div class="kv"><span class="k">Faz este mês</span><span class="v">${brl(+f.faz.mes||0)}</span></div>
    <div class="kv"><span class="k">Fez mês passado</span><span class="v">${brl(+f.faz.mes_passado||0)}</span></div>
    <div class="kv"><span class="k">Média por dia</span><span class="v">${brl(+f.faz.media_dia||0)} · ${+f.faz.dias_30||0} dias de venda em 30</span></div>
    ${f.faz.assina_desde?`<div class="kv"><span class="k">Assina desde</span><span class="v">${esc(f.faz.assina_desde)} · ${tempoAssinante(f).dias} dias${tempoAssinante(f).mensalidades?` · ${tempoAssinante(f).mensalidades}ª mensalidade`:""}</span></div>`:""}`:""}
    ${f.email?`<div class="kv"><span class="k">E-mail</span><span class="v">${esc(f.email)}</span></div>`:""}
    ${f.cidade?`<div class="kv"><span class="k">Cidade</span><span class="v">${esc(f.cidade)}</span></div>`:""}
    ${f.entrou?`<div class="kv"><span class="k">Entrou em</span><span class="v">${dbr(f.entrou)}</span></div>`:""}
    ${f.pago?`<div class="kv"><span class="k">${f.anual?"Paga por ano":"Paga por mês"}</span><span class="v">${brl(f.pago)}</span></div>`:""}
    ${f.atrasado?`<div class="kv"><span class="k">Renovação</span><span class="v" style="color:var(--bad)">não pagou o Pix${f.renova?" · Hotmart tenta de novo "+dbr(f.renova):""}</span></div>`
      :f.renova?`<div class="kv"><span class="k">Renova em</span><span class="v">${dbr(f.renova)} · ${dias(f.renova)}d</span></div>`:""}
    ${f.fim?`<div class="kv"><span class="k">Teste acaba em</span><span class="v">${dbr(f.fim)} · ${dias(f.fim)}d</span></div>`:""}
    <div class="kv"><span class="k">Parado há</span><span class="v">${Math.round(f.d)} dias</span></div>
    <div class="kv"><span class="k">Prioridade</span><span class="v num">${f.score}/100</span></div>
   </div>
   <div class="dr-sec"><h4>Resultados dele na VANT</h4>
    <div id="dr-res" data-cartao="${f.cartaoId}"><p class="nota" style="margin:0">Carregando…</p></div></div>
   ${f.hot?`<div class="dr-sec"><h4>Assinatura na Hotmart</h4>
    <div class="kv"><span class="k">Situação</span><span class="v">${esc(f.hot.situacao||"—")}</span></div>
    ${f.hot.plano?`<div class="kv"><span class="k">Plano</span><span class="v">${esc(f.hot.plano)}</span></div>`:""}
    ${f.hot.valor?`<div class="kv"><span class="k">Valor</span><span class="v">${brl(f.hot.valor)}</span></div>`:""}
    ${f.hot.recorrencia&&assinaturaDePe(f.hot)?`<div class="kv"><span class="k">Cobranças já feitas</span><span class="v num">${f.hot.recorrencia}</span></div>`:""}
    ${f.hot.assinou_em?`<div class="kv"><span class="k">Assinou em</span><span class="v">${esc(f.hot.assinou_em)}</span></div>`:""}
    ${f.hot.cobra_em?`<div class="kv"><span class="k">Próxima cobrança</span><span class="v">${esc(f.hot.cobra_em)}${f.hot.dias_pra_cobrar!=null?" · "+f.hot.dias_pra_cobrar+"d":""}</span></div>`:""}
    ${f.hot.pagamento?`<div class="kv"><span class="k">Forma de pagamento</span><span class="v">${esc(f.hot.pagamento)}</span></div>`:""}
   </div>`:""}
   <div class="dr-sec"><h4>Situação</h4>
    <p style="margin:0;font-size:13px;line-height:1.55">${f.porque}</p></div>
   <div class="dr-sec"><h4>Descrição do lead</h4>
    <textarea class="txtarea" data-desc rows="3" placeholder="Ex.: vende bolo no sinal da Raposo, prefere áudio, só responde de noite">${esc(descDe(f))}</textarea>
    <p class="nota" style="margin:6px 0 0">Fica à mostra no cartão da esteira, sem precisar abrir. Salva ao sair do campo (ou Ctrl+Enter). Quem pegar a ficha depois vê também.</p></div>
   <div class="dr-sec"><h4>Onde ele está na esteira</h4>
    <div class="trilha">${cols.map(([c,t],i)=>`<span class="tstep ${c===et?(c==="acabou"?"bad":"now"):(i<idx?"pass":"")}">${esc(t)}</span>`).join("")}</div>
    <p class="nota" style="margin:11px 0 0"><b>Mover para:</b></p>
    <div class="mover">${cols.filter(([c])=>c!==et).map(([c,t])=>{
      const frente=cols.findIndex(x=>x[0]===c)>idx;
      const trava=frente&&!pronto&&!ehMovida(f.e);   // no upgrade o comercial move pela conversa
      return `<button class="mv" data-mover="${c}" ${trava?"disabled":""} title="${trava?"Faça as atividades desta etapa antes de avançar":"Mover para "+t}">${trava?"🔒 ":""}${esc(t)}</button>`;}).join("")}</div>
    ${!pronto?`<p class="nota">Só dá pra <b>avançar</b> depois que as atividades desta etapa estiverem feitas. Voltar é sempre liberado.</p>`:""}
   </div>
   ${semMotivo?`<div class="dr-sec" style="background:var(--bad-s)">
     <h4 style="color:var(--bad)">Falta o motivo</h4>
     <p style="margin:0;font-size:12.5px;line-height:1.5">Enquanto o motivo de não ter fechado não for escrito na primeira atividade,
     esta ficha conta como <b>lead sem contato</b> nas Métricas.</p></div>`:""}
   ${foco==="conversa"?"":`<div class="dr-sec"><h4>Conversa no WhatsApp</h4>${chatHTML(f)}</div>`}
   <div class="dr-sec"><h4>Atividades desta etapa</h4>
    <div id="dr-ativs">${ats.map((a,i)=>ativHTML(f,a,i,fei.includes(i))).join("")}</div>
    <button class="btn go block" style="margin-top:9px" id="dr-avancar" ${pronto?"":"disabled"}>
      ${pronto?"Avançar de etapa →":"Faça as atividades para avançar"}</button>
   </div>
   <div class="dr-sec"><h4>Ir para a fila</h4>
    <button class="btn block" id="dr-fila">Colocar como próximo em Hoje</button></div>
  </div>`;
 dr.dataset.id=String(id); dr.dataset.id=""; dr.dataset.on="1";veu.dataset.on="1";
 document.getElementById("dr-x").onclick=fechar;
 ligarDono(f);
 veu.onclick=fechar;
 ligarAtividades(dr,f); ligarChat(dr,f); ligarDesc(dr,f);
 void carregarResultados(f);
 ["dr-zap-fix","dr-zap-edit"].forEach(id=>{const b=document.getElementById(id); if(b) b.onclick=()=>corrigirZap(f);});
 {const b=document.getElementById("dr-zap-errado"); if(b) b.onclick=()=>marcarErrado(f);}
 dr.querySelectorAll("[data-mover]").forEach(b=>{if(!b.disabled)b.onclick=()=>mover(f,b.dataset.mover);});
 const av=document.getElementById("dr-avancar");if(av&&!av.disabled)av.onclick=()=>avancar(f);
 document.getElementById("dr-fila").onclick=()=>{
  const q=fila(),i=q.findIndex(x=>x.id===f.id);
  if(i>=0){S.pos=i;salvar();fechar();aba("hoje");renderHoje();window.scrollTo({top:0});}
  else toast("Essa ficha já foi fechada hoje");};
}
function fechar(){document.getElementById("drawer").dataset.on="0";document.getElementById("veu").dataset.on="0";}
/* Abre a ficha a partir de outra tela (Admin · Assinaturas) pelo id do cartão no banco (20/12/2026, Rick:
   quem cancelou ou parou de pagar também precisa mostrar o resultado). Se a ficha não está entre as
   carregadas (fora da visão de quem está logado, ou já arquivada), abre só os resultados dela. */
// <ficha-do-cartao>
function abrirFichaDoCartao(cartao,nome){
 const f=FICHAS.find(x=>x.cartaoId===+cartao);
 if(f){ abrir(f.id); return "ficha"; }
 const dr=document.getElementById("drawer"),veu=document.getElementById("veu");
 dr.innerHTML=`<div class="dr-head"><div style="min-width:0"><h3>${esc(nome||"Ficha")}</h3>
   <p style="margin:3px 0 0;font-size:12px;color:var(--dim)">Esta ficha não está nas suas esteiras agora. Aqui vão só os resultados.</p></div>
   <button class="fechar" id="dr-x" aria-label="Fechar"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div>
  <div class="dr-body"><div class="dr-sec"><h4>Resultados dele na VANT</h4>
   <div id="dr-res" data-cartao="${+cartao}"><p class="nota" style="margin:0">Carregando…</p></div></div></div>`;
 dr.dataset.on="1";veu.dataset.on="1";
 document.getElementById("dr-x").onclick=fechar;veu.onclick=fechar;
 void carregarResultados({cartaoId:+cartao});
 return "resultados";
}
// </ficha-do-cartao>
window.abrirFichaDoCartao=abrirFichaDoCartao;
document.addEventListener("keydown",e=>{if(e.key==="Escape")fechar();});

/* ===== LISTA (drill-down das métricas) ===== */
function abrirLista(titulo,sub,pessoas,total){
 const dr=document.getElementById("drawer"),veu=document.getElementById("veu");
 dr.innerHTML=`<div class="dr-head"><div style="min-width:0"><h3>${esc(titulo)}</h3>
   <p style="margin:3px 0 0;font-size:12px;color:var(--dim)">${esc(sub)}</p></div>
   <button class="fechar" id="dr-x" aria-label="Fechar"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div>
  <div class="dr-body"><div class="dr-sec">
   ${pessoas.length>8?`<input id="busca-lista" class="txtarea" style="min-height:0;margin-bottom:9px" placeholder="Buscar por nome, WhatsApp ou cupom…" aria-label="Buscar na lista">`:""}
   ${pessoas.length?pessoas.map(p=>`<button class="lista-p" data-painel="${p.id}" data-busca="${esc((p.n+" "+p.zap+" "+(p.ref||"")+" "+(p.email||"")).toLowerCase())}">
     <span class="dot" style="background:var(--${E[p.e].cor})"></span>
     <span class="nm">${esc(p.n)}<span class="mt" style="display:block;font-weight:400">${esc(E[p.e].nome)} · zap ${esc(p.zap)} · ${esc(p.ref||"—")}</span></span>
     <span class="mt num">${Math.round(p.d)}d</span></button>`).join("")
    :`<p class="nota" style="margin:0">Ninguém nesta lista.</p>`}
   ${total&&total>pessoas.length?`<p class="nota">Mostrando as <b>${pessoas.length}</b> fichas abertas; o total de <b>${total}</b> inclui quem já foi fechado ou arquivado.</p>`:""}
  </div></div>`;
 dr.dataset.on="1";veu.dataset.on="1";
 document.getElementById("dr-x").onclick=fechar;veu.onclick=fechar;
 dr.querySelectorAll("[data-painel]").forEach(b=>b.onclick=()=>abrir(+b.dataset.painel));
 const bl=dr.querySelector("#busca-lista");
 if(bl) bl.oninput=()=>{const q=bl.value.trim().toLowerCase();
   dr.querySelectorAll(".lista-p").forEach(b=>b.hidden=!!q&&!b.dataset.busca.includes(q));};
}

/* ===== RELATÓRIO MENSAL (vem pronto do banco: crm_relatorio_mensal) ===== */
const MESES_PT=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const mesNome=m=>{const [a,b]=m.split("-");return MESES_PT[+b-1]+"/"+a.slice(2);};
const pct=v=>v==null?"—":String(v).replace(".",",")+"%";
function relatorioHTML(){
 if(!REL.length) return "";
 const cols=REL.map(r=>`<th class="n">${mesNome(r.mes)}${r.parcial?"<br><span style='font-weight:500;font-size:9.5px'>até hoje</span>":""}</th>`).join("");
 const linha=(rotulo,fn,opts={})=>`<tr><td${opts.forte?' style="font-weight:700"':''}>${rotulo}</td>${REL.map(r=>{
   const v=fn(r); const cor=opts.cor?opts.cor(r):null;
   return `<td class="n"${cor?` style="color:var(--${cor});font-weight:700"`:""}>${v==null?"—":v}</td>`;}).join("")}</tr>`;
 const conv=r=>r.conversao_pct, churnS=r=>r.churn_safra_pct, churnM=r=>r.churn_mensal_pct;
 const corConv=r=>r.parcial?null:(conv(r)>=15?"c2":conv(r)>=10?"warn":"bad");
 const corChurn=v=>v==null?null:(v<=20?"c2":v<=35?"warn":"bad");
 // leitura automática: mês fechado mais recente
 const fech=REL.filter(r=>!r.parcial), u=fech[fech.length-1], ant=fech[fech.length-2];
 let leitura="";
 if(u){
  const cadaN=u.conversao_pct?Math.round(100/u.conversao_pct):null;
  leitura=`Em <b>${mesNome(u.mes)}</b> entraram <b>${u.contas} contas</b> e <b>${u.assinaram}</b> assinaram — <b>${pct(u.conversao_pct)}</b>${cadaN?`, ou <b>1 venda a cada ${cadaN} contas</b>`:""}.`;
  if(ant&&ant.conversao_pct!=null&&u.conversao_pct!=null){
   const d=(u.conversao_pct-ant.conversao_pct).toFixed(1).replace(".",",");
   leitura+=` Contra ${mesNome(ant.mes)}: ${u.conversao_pct>=ant.conversao_pct?"+":""}${d} ponto${Math.abs(u.conversao_pct-ant.conversao_pct)===1?"":"s"}.`;}
  if(u.churn_safra_pct!=null) leitura+=` Da safra de ${mesNome(u.mes)}, <b>${pct(u.churn_safra_pct)}</b> já pararam de pagar.`;
  const semAbrir=u.contas-u.abriram;
  if(u.contas) leitura+=` <b>${semAbrir} das ${u.contas} contas (${Math.round(semAbrir/u.contas*100)}%) nunca abriram o app</b> — é aí que o funil mais vaza.`;
 }
 return `
 <h2 class="sec">Resumo por mês · direto do banco</h2>
 <div class="box pad" style="overflow-x:auto">
  <table class="tabela" style="min-width:${120+REL.length*84}px">
   <tr><th>Mês</th>${cols}</tr>
   ${linha("Leads na LP",r=>r.leads)}
   ${linha("Contas criadas",r=>r.contas,{forte:true})}
   ${linha("Abriram o app",r=>`${r.abriram}${r.contas?` · ${Math.round(r.abriram/r.contas*100)}%`:""}`)}
   ${linha("Registraram venda",r=>`${r.venderam}${r.contas?` · ${Math.round(r.venderam/r.contas*100)}%`:""}`)}
   ${linha("Assinaram (dessa safra)",r=>r.assinaram)}
   ${linha("Conversão",r=>pct(conv(r)),{forte:true,cor:corConv})}
   ${linha("Vendas no mês",r=>r.vendas,{forte:true})}
   ${linha("Ainda pagando hoje",r=>r.ainda_ativas)}
   ${linha("Churn da safra",r=>pct(churnS(r)),{cor:r=>r.parcial?null:corChurn(churnS(r))})}
   ${linha("Churn no mês",r=>r.ativas_inicio?`${pct(churnM(r))} <span style="font-weight:400;color:var(--faint)">(${r.pararam}/${r.ativas_inicio})</span>`:"—",{cor:r=>corChurn(churnM(r))})}
   ${ehDono()?linha("Receita Hotmart",r=>r.receita!=null?brl(r.receita):"—",{forte:true}):""}
   ${ehDono()?linha("· novas + renovações",r=>r.hot_novas!=null?`${r.hot_novas} + ${r.hot_renov}`:"—"):""}
  </table>
  ${leitura?`<div class="temp" style="margin-top:12px"><span class="e">📊</span><span>${leitura}</span></div>`:""}
  <p class="nota"><b>Como ler:</b> "Assinaram (dessa safra)" conta quem criou conta naquele mês e assinou em qualquer momento; "Vendas no mês" conta assinaturas criadas naquele mês, de qualquer safra. Churn da safra = de quem assinou no mês, quantos já pararam. Churn no mês = quem parou naquele mês ÷ quem estava ativo no início dele.
  ${ehDono()?"Receita Hotmart só existe desde 16/08 (webhook); junho e julho dependem da API da Hotmart.":""}
  Setembro é parcial: a safra ainda está decidindo, e 22 dos que "pararam" ainda estão em retentativa de cobrança na Hotmart.</p>
 </div>`;
}

/* ===== FILTRO DE DATAS DAS MÉTRICAS (crm_numeros_periodo) ===== */
const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
function periodoDe(preset){
 const h=hojeZero(), d=new Date(h);
 if(preset==="hoje") return [iso(h),iso(h)];
 if(preset==="7"){d.setDate(d.getDate()-6);return [iso(d),iso(h)];}
 if(preset==="30"){d.setDate(d.getDate()-29);return [iso(d),iso(h)];}
 if(preset==="mes") return [iso(new Date(h.getFullYear(),h.getMonth(),1)),iso(h)];
 if(preset==="mesant"){const a=new Date(h.getFullYear(),h.getMonth()-1,1), b=new Date(h.getFullYear(),h.getMonth(),0);return [iso(a),iso(b)];}
 return [PER_DE||iso(h),PER_ATE||iso(h)];
}
async function carregarPeriodo(){
 const [de,ate]=periodoDe(PER_PRESET); PER_DE=de; PER_ATE=ate;
 PERIODO=await chamar("crm_numeros_periodo",{p_de:de,p_ate:ate});
 mostrarProblemas(); renderMetricas();
}
function periodoHTML(){
 const P=PERIODO, pres=[["hoje","Hoje"],["7","7 dias"],["30","30 dias"],["mes","Este mês"],["mesant","Mês passado"],["custom","Escolher"]];
 const pc=(a,b)=>b?Math.round(a/b*100)+"%":"—";
 const dias=P?Math.round((new Date(P.ate+"T12:00:00")-new Date(P.de+"T12:00:00"))/86400000)+1:0;
 const maxC=P?Math.max(1,...P.por_dia.map(x=>+x.contatos)):1;
 return `
 <h2 class="sec">Números do período</h2>
 <div class="box pad">
  <div class="periodo">
   ${pres.map(([k,t])=>`<button class="pre" data-pre="${k}" aria-pressed="${PER_PRESET===k}">${t}</button>`).join("")}
   <span style="display:${PER_PRESET==="custom"?"inline-flex":"none"};gap:6px;align-items:center;font-size:12px;color:var(--dim)">
    de <input type="date" id="perDe" value="${PER_DE||""}"> até <input type="date" id="perAte" value="${PER_ATE||""}"> <button class="btn ghost" id="perOk" style="padding:5px 10px;font-size:12px">Aplicar</button></span>
   ${P?`<span style="margin-left:auto;font-size:11.5px;color:var(--dim)">${dbr(P.de)} → ${dbr(P.ate)} · ${dias} dia${dias===1?"":"s"}</span>`:""}
  </div>
  ${!P?`<p class="nota" style="margin:0">Carregando o período…</p>`:`
  <div class="taxas" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
   <div class="taxa" style="cursor:default"><div class="k">Contatos feitos</div><div class="v num" style="color:var(--c2)">${P.contatos}</div><div class="s">${P.msgs_enviadas} mensagens enviadas · ${P.msgs_respostas} respostas registradas</div><div class="bar"><i style="width:${Math.min(100,P.contatos/Math.max(1,META.contatos*dias)*100)}%;background:var(--c2)"></i></div></div>
   <div class="taxa" style="cursor:default"><div class="k">Meta de contatos</div><div class="v num" style="color:var(--${P.contatos>=META.contatos*dias?"c2":"warn"})">${pc(P.contatos,META.contatos*dias)}</div><div class="s">${P.contatos} de ${META.contatos*dias} (${META.contatos}/dia × ${dias})</div><div class="bar"><i style="width:${Math.min(100,P.contatos/Math.max(1,META.contatos*dias)*100)}%;background:var(--${P.contatos>=META.contatos*dias?"c2":"warn"})"></i></div></div>
   <div class="taxa" style="cursor:default"><div class="k">Vendas Hotmart</div><div class="v num" style="color:var(--c2)">${P.vendas_novas}<span style="font-size:14px;color:var(--dim)"> + ${P.vendas_renov} renov.</span></div><div class="s">meta ${META.vendas}/dia = ${META.vendas*dias} no período${P.receita!=null?" · "+brl(P.receita)+" aprovados":""}</div><div class="bar"><i style="width:${Math.min(100,P.vendas_novas/Math.max(1,META.vendas*dias)*100)}%;background:var(--c2)"></i></div></div>
   <div class="taxa" style="cursor:default"><div class="k">Leads na página</div><div class="v num" style="color:var(--c4)">${P.leads}</div><div class="s">deixaram contato na landing nesse período</div><div class="bar"><i style="width:100%;background:var(--c4)"></i></div></div>
   <div class="taxa" style="cursor:default"><div class="k">Contas criadas</div><div class="v num" style="color:var(--c1)">${P.contas}</div><div class="s">${P.abriram} abriram (${pc(P.abriram,P.contas)}) · ${P.venderam} registraram venda (${pc(P.venderam,P.contas)})</div><div class="bar"><i style="width:${P.contas?P.abriram/P.contas*100:0}%;background:var(--c1)"></i></div></div>
   <div class="taxa" style="cursor:default"><div class="k">Conversão da safra</div><div class="v num" style="color:var(--c2)">${pc(P.assinaram,P.contas)}</div><div class="s">${P.assinaram} assinaram de ${P.contas} que entraram no período</div><div class="bar"><i style="width:${P.contas?Math.min(100,P.assinaram/P.contas*100):0}%;background:var(--c2)"></i></div></div>
   <div class="taxa" style="cursor:default"><div class="k">Taxa de resposta</div><div class="v num" style="color:var(--c2)">${pc(P.respondeu,P.desfechos)}</div><div class="s">${P.respondeu} responderam de ${P.desfechos} desfechos marcados</div><div class="bar"><i style="width:${P.desfechos?P.respondeu/P.desfechos*100:0}%;background:var(--c2)"></i></div></div>
  </div>
  ${P.por_dia.length?`<div class="barras" role="img" aria-label="Pessoas contatadas por dia" style="margin-top:12px">
   ${P.por_dia.map(x=>`<div class="c2"><span class="bb" style="height:${Math.max(4,+x.contatos/maxC*100)}%" title="${dbr(x.d)}: ${x.contatos} pessoas"></span><span class="dt">${String(x.d).slice(8,10)}</span></div>`).join("")}</div>
   <div class="legend"><span><span class="dot" style="background:var(--c1)"></span>pessoas contatadas por dia (só dias com contato)</span></div>`:""}
  <p class="nota"><b>Como ler:</b> contatos, mensagens, vendas e leads são o que <b>aconteceu</b> nas datas escolhidas. Contas, abriram, venderam e assinaram são a <b>safra</b>: quem criou conta nessas datas e o que fez depois (até hoje). Um contato = uma pessoa que recebeu mensagem pelo CRM ou teve desfecho marcado no dia.</p>`}
 </div>`;
}
function ligarPeriodo(){
 document.querySelectorAll("[data-pre]").forEach(b=>b.onclick=()=>{PER_PRESET=b.dataset.pre; if(PER_PRESET!=="custom") carregarPeriodo(); else renderMetricas();});
 const ok=document.getElementById("perOk");
 if(ok) ok.onclick=()=>{const a=document.getElementById("perDe").value,b=document.getElementById("perAte").value;
   if(!a||!b||b<a){toast("Escolha um período válido");return;} PER_DE=a;PER_ATE=b;PER_PRESET="custom";carregarPeriodo();};
}
/* metas do dia — só o dono muda */
function ligarMetas(){
 const ok=document.getElementById("metaOk"); if(!ok) return;
 ok.onclick=async()=>{
  const c=+document.getElementById("metaC").value, v=+document.getElementById("metaV").value;
  if(!(c>=1&&c<=500)||!(v>=0&&v<=100)){toast("Contatos de 1 a 500; vendas de 0 a 100");return;}
  const {data,error}=await sb.rpc("crm_metas_salvar",{p_contatos:c,p_vendas:v});
  if(error){toast(error.message);return;}
  AJUSTES.metas=data; aplicarAjustes(); toast("Meta salva: "+c+" contatos e "+v+" venda"+(v===1?"":"s")+" por dia"); render();
 };
}

/* ===== TELA MÉTRICAS ===== */
function renderMetricas(){
 const tc=temposDeConversa();
 const fe=fechados().map(e=>e.fechado).filter(x=>x!=="contato_errado");
 const resp=fe.filter(x=>x==="respondeu"||x==="ganhou").length;
 const taxaResp=fe.length?Math.round(resp/fe.length*100):null;
 const todas=FICHAS.filter(f=>!escondida(f));

 const cards=[
  {k:"Pessoas que entraram",v:BASES.base,suf:"",s:"contas criadas no total",cor:"c4",pct:100,
   lista:()=>abrirLista("Pessoas que entraram",`${NUM.contas} contas criadas — quem ainda não virou nada está na esteira Base`,todas.filter(f=>f.e==="base"),BASES.base)},
  {k:"Taxa de conversão",v:NUM.contas?String((NUM.assinaram/NUM.contas*100).toFixed(1)).replace(".",","):"—",suf:"%",s:`${NUM.assinaram} assinaram de ${NUM.contas} contas`,cor:"c1",pct:NUM.contas?NUM.assinaram/NUM.contas*100:0,
   lista:()=>abrirLista("Quem assinou",`${NUM.assinaram} pessoas assinaram alguma vez · ${NUM.pagando} pagam hoje`,todas.filter(f=>f.e==="pagante"),BASES.assinaram)},
  {k:"Taxa de resposta",v:taxaResp===null?"—":taxaResp,suf:taxaResp===null?"":"%",
   s:taxaResp===null?"marque um desfecho para começar a medir":`${resp} responderam de ${fe.length} contatos`,cor:"c2",pct:taxaResp||0,
   lista:()=>abrirLista("Taxa de resposta","Alimentada pelo botão Respondeu no desfecho de cada contato",[],0)},
  {k:"Taxa de fechamento",v:"4,7",suf:"%",s:"17 assinaram de 363 testes",cor:"c2",pct:4.7,
   lista:()=>abrirLista("Testes que não fecharam","298 acabaram sem contato · falta o motivo em cada um",todas.filter(f=>etapaDe(f)==="acabou"),TRIAL_HIST.semContato)},
  {k:"Taxa de inadimplência",v:"13,6",suf:"%",s:"11 em atraso de 81 assinaturas",cor:"c3",pct:13.6,
   lista:()=>abrirLista("Quem parou de pagar",`${brl(GRANA.naoPagas)} por mês parados · ${GRANA.naoPagasQtd} assinaturas`,todas.filter(f=>f.e==="perdido"),BASES.parou+BASES.atraso)}
 ];
 const funil=[["Contas criadas",BASES.base,"c4"],["Abriram o app",BASES.abriram,"c1"],["Registraram venda",BASES.venderam,"c1"],["Assinaram",BASES.assinaram,"c2"],["Pagando hoje",BASES.pagante,"c2"]];
 const maxF=funil[0][1],maxR=Math.max(...RITMO.map(r=>r[1]));

 document.getElementById("p-metricas").innerHTML=`
 ${periodoHTML()}
 ${relatorioHTML()}
 ${metaResgateHTML()}${metaResgateTabelaHTML()}
 <h2 class="sec">Os números do Yan · clique em qualquer um para ver quem são</h2>
 <div class="taxas">${cards.map((t,i)=>`<button class="taxa" data-card="${i}">
   <span class="ver">ver lista ↗</span>
   <div class="k">${t.k}</div><div class="v num" style="color:var(--${t.cor})">${t.v}<span style="font-size:17px">${t.suf}</span></div>
   <div class="s">${t.s}</div><div class="bar"><i style="width:${Math.min(100,t.pct)}%;background:var(--${t.cor})"></i></div>
 </button>`).join("")}</div>

 <h2 class="sec">Seus tempos de resposta</h2>
 <div class="box pad">
  <div class="taxas" style="grid-template-columns:repeat(auto-fit,minmax(152px,1fr))">
   <div class="taxa" style="cursor:default;border-color:var(--bad)">
    <div class="k" style="color:var(--bad)">Demora pra chamar o lead</div>
    <div class="v num" style="color:var(--bad)">7,6<span style="font-size:15px"> dias</span></div>
    <div class="s">mediana 7,7 dias · <b>o teste dura 3</b></div>
    <div class="bar"><i style="width:100%;background:var(--bad)"></i></div></div>
   <div class="taxa" style="cursor:default">
    <div class="k">Tempo médio de resposta</div>
    ${tc.media!=null?`<div class="v num" style="color:var(--${tc.media<=60?"c2":tc.media<=240?"warn":"bad"})">${tc.media<60?Math.round(tc.media)+'<span style="font-size:15px"> min</span>':tc.media<1440?(tc.media/60).toFixed(1).replace(".",",")+'<span style="font-size:15px"> h</span>':(tc.media/1440).toFixed(1).replace(".",",")+'<span style="font-size:15px"> dias</span>'}</div>
    <div class="s">do lead responder até você responder de volta · ${tc.respondidas} conversa${tc.respondidas===1?"":"s"}</div>
    <div class="bar"><i style="width:${Math.min(100,tc.media/240*100)}%;background:var(--${tc.media<=60?"c2":tc.media<=240?"warn":"bad"})"></i></div>`
    :`<div class="v num" style="color:var(--faint)">—</div>
    <div class="s">aparece quando você registrar as respostas dos leads nas fichas</div>
    <div class="bar"><i style="width:0%"></i></div>`}</div>
   <div class="taxa" style="cursor:default">
    <div class="k">Intervalo de follow-up</div>
    <div class="v num" style="color:var(--warn)">0,2<span style="font-size:15px"> dias</span></div>
    <div class="s">é rajada, não follow-up: várias marcações na mesma sessão</div>
    <div class="bar"><i style="width:8%;background:var(--warn)"></i></div></div>
   <div class="taxa" style="cursor:default">
    <div class="k">Horário de mais resposta</div>
    ${tc.pico!=null?`<div class="v num" style="color:var(--c2)">${String(tc.pico).padStart(2,"0")}h–${String(tc.pico+1).padStart(2,"0")}h</div>
    <div class="s">${tc.picoQtd} de ${tc.respostasDele} respostas dos leads chegaram nessa hora</div>
    <div class="bar"><i style="width:${Math.round(tc.picoQtd/tc.respostasDele*100)}%;background:var(--c2)"></i></div>`
    :`<div class="v" style="color:var(--faint);font-size:19px">—</div>
    <div class="s">aparece quando houver respostas registradas</div>
    <div class="bar"><i style="width:0%"></i></div>`}</div>
  </div>
  <p class="nota"><b>O número de cima é o mais grave da operação inteira.</b> Você leva em média
  <b>7,6 dias</b> pra falar com um lead pela primeira vez — e o teste grátis dura <b>3 dias</b>.
  Quando a conversa começa, o teste já acabou há quase cinco dias. Não é falta de esforço:
  é a fila que nunca apontou pra pessoa certa no dia certo.</p>
 </div>

 <h2 class="sec">Quanto tempo por dia dentro do CRM</h2>
 <div class="box pad">
  <table class="tabela">
   <tr><th>Dia</th><th>Entrou</th><th>Saiu</th><th class="n">Janela</th><th class="n">Tarefas</th><th class="n">Por tarefa</th></tr>
   ${FOCO.map(f=>{const mpt=(f.min/f.tar);return `<tr>
     <td class="num">${f.d}</td><td class="num">${f.ini}</td><td class="num">${f.fim}</td>
     <td class="n">${f.min<60?f.min+"min":(Math.floor(f.min/60)+"h"+String(f.min%60).padStart(2,"0"))}</td>
     <td class="n">${f.tar}</td>
     <td class="n" style="color:var(--${mpt<1?"bad":mpt<3?"warn":"c2"})">${mpt<1?Math.round(mpt*60)+"s":mpt.toFixed(1)+"min"}</td></tr>`;}).join("")}
   <tr style="border-top:2px solid var(--line2)"><td><b>9 dias em 27</b></td><td colspan="2" class="num">33% dos dias</td>
     <td class="n"><b>18h49</b></td><td class="n"><b>203</b></td><td class="n"><b>5,6min</b></td></tr>
  </table>
  <div class="temp q" style="margin-top:13px"><span class="e">⚠️</span><span>
   <b>Ele trabalhou no CRM em 9 dias de 27 — e a última vez foi 15/09, há uma semana.</b>
   A janela média nos dias que trabalhou é de <b>2h05</b>. Mas o que importa é a última coluna:
   em 12/09 foram <b>34 tarefas em 22 minutos</b> e em 13/09 <b>23 em 13 minutos</b> — cerca de
   <b>36 segundos por tarefa</b>. Não existe conversa de WhatsApp de 36 segundos com 34 pessoas seguidas.
   Isso é marcação em lote, e é a prova que faltava de por que contato e não-contato converteram igual.</span></div>
  <p class="nota">Os dias de <b>26/08</b> (18 min por tarefa) e <b>10/09</b> (6,6 min) parecem trabalho de verdade.
  O de 07/09 são 3 tarefas espalhadas em 6 horas — janela longa, trabalho nenhum.
  Com a atividade amarrada ao envio da mensagem, essa coluna passa a medir conversa de verdade.</p>
 </div>

 <h2 class="sec">Quanto a gente fecha · e qual deve ser a meta</h2>
 <div class="box pad">
  <div class="funil" style="margin-bottom:14px">
   ${[["Junho",FECHOU.jun],["Julho",FECHOU.jul],["Agosto",FECHOU.ago],["Setembro (até dia 22)",FECHOU.set]].map(([m,v])=>`
     <div class="fstep" style="cursor:default"><span class="lbl">${m}</span>
      <span class="track"><i style="width:${v/40*100}%;background:var(--c2)"></i></span>
      <span class="v num">${v}</span></div>`).join("")}
  </div>
  <table class="tabela">
   <tr><th>Como as 108 assinaturas aconteceram</th><th class="n">Qtd</th><th class="n">Parte</th></tr>
   <tr><td>Assinaram <b>sozinhas</b>, sem nenhum contato seu</td><td class="n">${FECHOU.sozinhas}</td><td class="n">69,4%</td></tr>
   <tr><td>Tiveram <b>contato seu</b> antes de assinar</td><td class="n">${FECHOU.comYan}</td><td class="n">30,6%</td></tr>
  </table>
  <div class="temp q" style="margin-top:14px"><span class="e">🎯</span><span>
   <b>A meta que proponho: ${META.contatos} contatos e ${META.vendas} assinatura fechada por dia útil.</b><br>
   A conta: 87 assinaturas em jun+jul+ago dão <b>29 por mês</b>, ou 1,3 por dia útil. Mas só 30,6% passam por você —
   então hoje você fecha <b>0,4 por dia</b>. Entram cerca de 230 cadastros por mês, ou 10,5 por dia útil:
   por isso <b>10 contatos</b>, que é falar com todo mundo que entra. Se 10% virarem assinatura — o dobro da taxa
   de hoje, justificado por falar no dia 1 em vez do dia 8 — dá <b>1 por dia</b>, ou 22 no mês.
   Seria <b>2,4× o que você fecha hoje</b>, sem depender de mais tráfego.</span></div>
  <p class="nota">A meta conta só as assinaturas <b>que você fechou</b>. As 69,4% que entram sozinhas não somam
  no seu placar — elas já aconteceriam de qualquer jeito. Quem define os dois números é o admin.</p>
  ${ehDono()?`<div class="meta-ed"><b>Meta por dia:</b> contatos <input type="number" id="metaC" min="1" max="500" value="${META.contatos}"> · vendas <input type="number" id="metaV" min="0" max="100" value="${META.vendas}">
    <button class="btn go" id="metaOk" style="padding:6px 12px;font-size:12px">Salvar meta</button><span style="color:var(--dim)">vale pro Yan e pro Rick, fica no banco</span></div>`
   :`<p class="nota" style="margin-top:8px">Meta atual: <b>${META.contatos} contatos</b> e <b>${META.vendas} venda${META.vendas===1?"":"s"}</b> por dia.</p>`}
 </div>

 <h2 class="sec">Onde as pessoas somem · clique em cada degrau</h2>
 <div class="box pad"><div class="funil">
  ${funil.map(([l,v,c],i)=>`<button class="fstep" data-funil="${i}">
    <span class="lbl">${l}</span><span class="track"><i style="width:${v/maxF*100}%;background:var(--${c})"></i></span>
    <span class="v num">${v}${i?` · ${Math.round(v/maxF*100)}%`:""}</span></button>`).join("")}</div>
  <p class="nota">O degrau mais caro é o primeiro: <b>${NUM.contas-NUM.abriram} pessoas criaram conta e nunca abriram o app</b>.
  Desse grupo só 1,5% assina; de quem registra uma venda, 38% assina — <b>25 vezes mais</b>.</p></div>

 <h2 class="sec">Seu ritmo de trabalho</h2>
 <div class="box pad"><div class="barras" role="img" aria-label="Atividades concluídas por dia">
  ${RITMO.map(([d,v])=>`<div class="c2"><span class="bb${v?"":" zero"}" style="height:${v?Math.max(4,v/maxR*100):2}%" title="${d}: ${v}"></span><span class="dt">${d.slice(0,2)}</span></div>`).join("")}</div>
  <div class="legend"><span><span class="dot" style="background:var(--c1)"></span>atividades concluídas no dia</span></div>
  <p class="nota"><b>Nenhuma atividade desde 15/09 — sete dias.</b> E o trabalho vem em rajada: 63 num dia, zero em cinco.
  A fila do Hoje existe pra trocar rajada por ritmo: 5 por dia, todo dia, nas fichas certas.</p></div>

 <h2 class="sec">A pergunta incômoda</h2>
 <div class="box pad"><table class="tabela">
  <tr><th>Grupo</th><th class="n">Pessoas</th><th class="n">Assinaram</th><th class="n">Taxa</th></tr>
  <tr><td>Nunca recebeu contato</td><td class="n">${TRIAL_HIST.semContato}</td><td class="n">${TRIAL_HIST.fechouSem}</td><td class="n">4,7%</td></tr>
  <tr><td>Recebeu pelo menos 1 contato</td><td class="n">${TRIAL_HIST.comContato}</td><td class="n">${TRIAL_HIST.fechouCom}</td><td class="n">4,6%</td></tr></table>
  <p class="nota"><b>Quem foi contatado converteu igual a quem não foi.</b> Isso não prova que contato não funciona — prova que
  <b>marcar tarefa no CRM antigo não significava que a conversa aconteceu</b>. Em 15/09 foram 63 tarefas marcadas em 25 fichas no mesmo dia: carimbo, não conversa.
  É por isso que aqui a atividade só é marcada quando você <b>envia a mensagem</b>, e marcar sem enviar trava a pessoa em vez de limpar a lista.</p></div>

 <p class="nota" style="margin-top:18px">Números lidos do banco de produção a cada abertura. Faturamento e assinaturas vêm do webhook
 da Hotmart (histórico a partir de 24/08). O que você marca, move, anota ou edita <b>fica no banco</b> — celular e computador veem a mesma coisa.</p>`;
 ligarPeriodo(); ligarMetas();

 document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>cards[+b.dataset.card].lista());
 const alvos=[
  ()=>abrirLista("Contas criadas",`${NUM.contas} pessoas criaram conta na Vant`,todas.filter(f=>f.e==="base"),BASES.base),
  ()=>abrirLista("Abriram o app",`${NUM.abriram} de ${NUM.contas} chegaram a abrir o app`,todas.filter(f=>f.e==="base"&&etapaDe(f)!=="frio"),BASES.abriram),
  ()=>abrirLista("Registraram venda",`${NUM.venderam} registraram pelo menos uma venda`,todas.filter(f=>etapaDe(f)==="usou"),BASES.venderam),
  ()=>abrirLista("Assinaram",`${NUM.assinaram} assinaram alguma vez`,todas.filter(f=>f.e==="pagante"),BASES.assinaram),
  ()=>abrirLista("Pagando hoje",`${NUM.pagando} assinaturas ativas na Hotmart`,todas.filter(f=>f.e==="pagante"),BASES.pagante)];
 document.querySelectorAll("[data-funil]").forEach(b=>b.onclick=()=>alvos[+b.dataset.funil]());
}

/* ===== TELA PARCEIROS · gerar e medir os links ===== */
const mesMais=(m,k)=>{const [a,n]=m.split("-").map(Number);const d=new Date(a,n-1+k,1);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");};
async function recarregarAfiliados(){ AFIL=(await chamar("crm_afiliados",{p_mes:MES_AFIL}))||[]; mostrarProblemas(); renderAfiliados(); }
function afiliadosHTML(){
 const soma=k=>AFIL.reduce((a,p)=>a+(+p[k]||0),0);
 const mes=esc(mesNome(MES_AFIL)), saldoTot=soma("com_confirmada"), dono=ehDono();
 const linha=(p)=>{
  const saldo=+p.com_confirmada||0, bloq=p.status==="bloqueado";
  return `<div class="afil${bloq?" bloq":""}" data-afil="${esc(p.code)}">
   <div class="afil-h"><b>${esc(p.nome)}</b><span class="pill">${esc(p.code)}</span>
    <span class="pill" style="color:var(--c4);border-color:var(--c4)">${esc(p.nivel_nome||p.nivel)} · ${p.vp} VP</span>
    <span class="pill">${p.pct_recorrente}% rec. · ${(+p.pct_recorrente)+(+p.pct_bonus)}% 1ª</span>
    ${bloq?`<span class="pill bad">bloqueado</span>`:""}
    <span style="margin-left:auto;font-size:11px;color:var(--dim)">${mes}: ${p.cadastros_mes?Math.round(p.assinaturas_mes/p.cadastros_mes*100):0}% viram assinatura · ${p.cliques_mes} cliques</span></div>
   <div class="afil-g">
    <div class="afil-n"><span>Cadastros · ${mes}</span><b class="num">${p.cadastros_mes}</b><i>${p.leads_mes} pessoas no mês · ${p.cadastros_total} no total</i></div>
    <div class="afil-n"><span>Assinaturas · ${mes}</span><b class="num">${p.assinaturas_mes}</b><i>${p.novos_mes} 1ª cobrança${p.novos_mes===1?"":"s"} · ${p.assinaturas_total} no total</i></div>
    <div class="afil-n"><span>Clientes ativos hoje</span><b class="num">${p.ativos}</b><i>${p.ativos_do_mes} assinaram em ${mes} e seguem</i></div>
    ${dono?`<div class="afil-n"><span>Receita líquida · ${mes}</span><b class="num">${brl(+p.receita_mes||0)}</b><i>${p.novos_mes} nova${p.novos_mes===1?"":"s"} + ${p.renov_mes} renov. · total ${brl(+p.receita_total||0)}</i></div>
    <div class="afil-n"><span>Comissão · ${mes}</span><b class="num">${brl(+p.com_mes||0)}</b><i>1ª ${brl(+p.com_novos_mes||0)} + renov. ${brl(+p.com_renov_mes||0)}${+p.com_pendente_mes?` · pendente ${brl(+p.com_pendente_mes)}`:""}${+p.com_cancelada_mes?` · cancelada ${brl(+p.com_cancelada_mes)}`:""} · acumulada ${brl(+p.com_acumulada||0)}</i></div>
    <div class="afil-n${saldo>0.009?" deve":""}"><span>Comissão paga · ${mes}</span><b class="num">${brl(+p.com_paga_mes||0)}</b><i>${saldo>0.009?"a pagar "+brl(saldo)+" (tudo)":"em dia"} · pago no total ${brl(+p.com_paga||0)}</i></div>`
    :`<div class="afil-n"><span>Cobranças · ${mes}</span><b class="num">${(+p.novos_mes||0)+(+p.renov_mes||0)}</b><i>${p.novos_mes} nova${p.novos_mes===1?"":"s"} + ${p.renov_mes} renov.</i></div>`}
   </div>
   <div class="afil-f">
    <button class="btn ghost" data-copiar-link="${esc(p.link)}" style="padding:7px 11px">Copiar link de indicação</button>
    ${dono?`<button class="btn ghost" data-copiar-link="${esc(p.painel)}" style="padding:7px 11px">Copiar link do painel</button>
    <a class="btn ghost" href="${esc(p.painel)}" target="_blank" rel="noopener" style="padding:7px 11px;text-decoration:none">Abrir painel ↗</a>
    ${(p.pagamentos||[]).slice(0,2).map(g=>`<span class="pill">${esc(g.em)} · ${brl(+g.valor)}${g.ref?" · "+esc(mesNome(g.ref)):""}</span>`).join("")}
    <button class="btn ghost" data-bloq="${esc(p.code)}" data-para="${bloq?"ativo":"bloqueado"}" style="margin-left:auto;padding:7px 11px;color:var(--${bloq?"c2":"bad"})">${bloq?"Desbloquear":"Bloquear"}</button>
    <button class="btn ghost" data-pagar="${esc(p.code)}" style="padding:7px 11px">Registrar pagamento</button>`:""}
   </div>
   <div class="afil-pg" hidden>
    <input class="txtarea" style="min-height:0" type="number" step="0.01" min="0.01" data-pg-valor value="${saldo>0?saldo.toFixed(2):""}" placeholder="Valor pago (R$)">
    <input class="txtarea" style="min-height:0" data-pg-obs placeholder="Obs. / ID da transação Pix">
    <button class="btn go" data-pg-ok>Confirmar ${mes}</button>
    <button class="btn ghost" data-pg-nao>Cancelar</button>
   </div>
  </div>`;};
 return `
 <h2 class="sec">Afiliados · o que aconteceu em ${mes}</h2>
 <div class="box pad">
  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
   <button class="btn ghost" id="afMesAnt" style="padding:6px 10px">‹</button>
   <b style="min-width:70px;text-align:center">${mes}</b>
   <button class="btn ghost" id="afMesProx" style="padding:6px 10px" ${MES_AFIL>=mesAtual()?"disabled":""}>›</button>
   <span style="font-size:12px;color:var(--dim);margin-left:auto">${AFIL.length} afiliados · no mês: ${soma("cadastros_mes")} cadastros · ${soma("assinaturas_mes")} assinaturas · ${soma("novos_mes")+soma("renov_mes")} cobranças${dono?` ·
    receita líquida <b>${brl(soma("receita_mes"))}</b> · comissão <b>${brl(soma("com_mes"))}</b> · paga <b>${brl(soma("com_paga_mes"))}</b> · <b style="color:var(--${saldoTot>0.009?"warn":"c2"})">${saldoTot>0.009?"a pagar (tudo) "+brl(saldoTot):"comissões em dia"}</b>`:""}</span>
  </div>
  ${AFIL.length?AFIL.map(linha).join(""):`<div class="vazio">Nenhum afiliado ainda.</div>`}
  <p class="nota">Cada número é só do mês escolhido (use ‹ › pra trocar); o total desde o início aparece pequeno embaixo. "Clientes ativos hoje" é estado de agora, não tem mês.${dono?"":" Valores em dinheiro, painel privado e pagamentos só aparecem pro dono."}
  Cada cobrança guarda a regra que valia no dia; reembolso, chargeback ou cancelamento cancelam a comissão sozinhos. Compras anteriores a 24/08 não estão na Hotmart ligada ao CRM.</p>
 </div>`;
}
function ligarAfiliados(el){
 const a=document.getElementById("afMesAnt"), p=document.getElementById("afMesProx");
 if(a) a.onclick=()=>{MES_AFIL=mesMais(MES_AFIL,-1); recarregarAfiliados();};
 if(p) p.onclick=()=>{MES_AFIL=mesMais(MES_AFIL,1); recarregarAfiliados();};
 el.querySelectorAll("[data-pagar]").forEach(b=>b.onclick=()=>{const c=b.closest(".afil").querySelector(".afil-pg"); c.hidden=!c.hidden; if(!c.hidden) c.querySelector("[data-pg-valor]").focus();});
 el.querySelectorAll("[data-pg-nao]").forEach(b=>b.onclick=()=>{b.closest(".afil-pg").hidden=true;});
 el.querySelectorAll("[data-pg-ok]").forEach(b=>b.onclick=async()=>{
  const box=b.closest(".afil"), code=box.dataset.afil, v=+box.querySelector("[data-pg-valor]").value, obs=box.querySelector("[data-pg-obs]").value;
  if(!(v>0)){ toast("Informe o valor pago"); return; }
  if(!confirm("Registrar pagamento de "+brl(v)+" para "+code+" ("+mesNome(MES_AFIL)+")?")) return;
  b.disabled=true;
  const {error}=await sb.rpc("crm_comissao_pagar",{p_code:code,p_valor:v,p_referencia:MES_AFIL,p_obs:obs,p_transacao:null});
  if(error){ toast(error.message); b.disabled=false; return; }
  toast("Pagamento registrado"); await recarregarAfiliados();
 });
 el.querySelectorAll("[data-bloq]").forEach(b=>b.onclick=async()=>{
  const code=b.dataset.bloq, para=b.dataset.para;
  if(!confirm((para==="bloqueado"?"Bloquear ":"Desbloquear ")+code+"? "+(para==="bloqueado"?"O painel e o link dele param de funcionar.":""))) return;
  const {error}=await sb.rpc("crm_afiliado_status",{p_code:code,p_status:para,p_novo_token:false});
  if(error){ toast(error.message); return; }
  toast(para==="bloqueado"?"Afiliado bloqueado":"Afiliado liberado"); await recarregarAfiliados();
 });
}
/* ===== KIT DO PARCEIRO (06/10/2026) — o Yan gera os links em 1 minuto =====
   1) cria o cupom na Hotmart; 2) digita o MESMO nome aqui + nome/@/WhatsApp →
   saem os 3 links de divulgação (app, página, checkout) + o painel privado, e a
   mensagem pronta pro WhatsApp do parceiro. Regra padrão: 50% na 1ª e 7% recorrente. */
const semAcento=t=>String(t||"").normalize("NFD").replace(/[̀-ͯ]/g,"");
const sugerirCodigo=nome=>{const w=semAcento(nome).toUpperCase().replace(/[^A-Z0-9 ]/g,"").trim().split(/\s+/)[0]||"";return w?(w.slice(0,12)+"5"):"";};
const zapFmt=z=>{const d=String(z||"").replace(/\D/g,"").replace(/^55/,"");return d.length>=10?`(${d.slice(0,2)}) ${d.slice(2,-4)}-${d.slice(-4)}`:d;};
const linksDe=p=>[
 {k:"app", t:"Link do app", d:"teste grátis direto no app", u:p.link_app||p.link},
 {k:"lp", t:"Link da página", d:"landing page com o cadastro", u:p.link_lp},
 {k:"ck", t:"Link de assinatura", d:"checkout Hotmart com o cupom", u:p.link_checkout},
 {k:"painel", t:"Painel do parceiro", d:"privado — só pra ele", u:p.painel, priv:true}].filter(l=>l.u);
function kitMsg(p){
 const nome=(p.nome||"").trim().split(/\s+/)[0]||"";
 const L=Object.fromEntries(linksDe(p).map(l=>[l.k,l.u]));
 return `Fala ${nome}! Bem-vindo(a) ao Vant Parceiros 🚀

Seus links (quem entrar e assinar por qualquer um deles vira comissão pra você):

📲 App — teste grátis:
${L.app||""}
${L.lp?`
🌐 Página da Vant:
${L.lp}
`:""}${L.ck?`
💳 Assinar direto (já com seu cupom):
${L.ck}
`:""}
Cupom: ${p.code}

📊 Seu painel (é só seu, não compartilha): quem entrou pelo seu link, quem está em teste, quanto vai receber e quando o Pix cai.
${L.painel||""}

Como funciona: ${p.pct_primeira}% na primeira mensalidade e ${p.pct_recorrente}% em todas as renovações enquanto o cliente continuar. O Pix cai todo dia ${p.dia_pagamento}.

Qualquer dúvida, me chama aqui.`;}
const zapLink=p=>"https://wa.me/"+(p.whatsapp||"")+"?text="+encodeURIComponent(kitMsg(p));
let KIT_NOVO=null, KIT_BUSCA="", KIT_ABERTO="";
function linksHTML(p){
 return `<div class="kit-links">${linksDe(p).map(l=>`<div class="kit-link${l.priv?" priv":""}">
   <div class="kl-t"><b>${esc(l.t)}</b><span>${esc(l.d)}</span><code>${esc(l.u)}</code></div>
   <button class="btn ghost" data-copiar-link="${esc(l.u)}">Copiar</button></div>`).join("")}</div>`;
}
function kitCardHTML(p, destaque){
 const aberto=destaque||KIT_ABERTO===p.code;
 return `<div class="kit${destaque?" novo":""}" data-kit="${esc(p.code)}">
  <div class="kit-h"><b>${esc(p.nome)}</b><span class="pill">${esc(p.code)}</span>${p.status==="bloqueado"?'<span class="pill bad">bloqueado</span>':""}
   <span class="pill">${esc(p.pct_primeira)}% + ${esc(p.pct_recorrente)}%</span>
   <span class="kit-c">${p.instagram?"@"+esc(p.instagram):""}${p.instagram&&p.whatsapp?" · ":""}${p.whatsapp?esc(zapFmt(p.whatsapp)):""}${!p.instagram&&!p.whatsapp?"sem contato":""}</span></div>
  ${aberto?linksHTML(p):""}
  <div class="kit-b">
   ${p.whatsapp?`<a class="btn go" href="${esc(zapLink(p))}" target="_blank" rel="noopener" style="text-decoration:none">Mandar kit no WhatsApp</a>`:`<button class="btn ghost" data-kit-zap="${esc(p.code)}">Pôr WhatsApp</button>`}
   <button class="btn ghost" data-kit-msg="${esc(p.code)}">Copiar mensagem</button>
   ${destaque?"":`<button class="btn ghost" data-kit-abrir="${esc(p.code)}">${aberto?"Esconder links":"Ver os links"}</button>`}
   <label class="kit-ok" title="O cupom com esse código já existe na Hotmart?"><input type="checkbox" data-cupom="${esc(p.code)}" ${p.cupom_hotmart_ok?"checked":""}> cupom na Hotmart</label>
  </div>
 </div>`;
}
function kitHTML(){
 const lista=PKIT.filter(p=>!KIT_BUSCA||semAcento((p.nome+" "+p.code+" "+(p.instagram||""))).toLowerCase().includes(semAcento(KIT_BUSCA).toLowerCase()));
 const semCupom=PKIT.filter(p=>!p.cupom_hotmart_ok&&p.status!=="bloqueado").length;
 return `
 <h2 class="sec">Gerar links de um parceiro</h2>
 <div class="box pad">
  <ol class="kit-passos" style="margin:0 0 12px">
   <li><b>Na Hotmart:</b> crie o cupom de desconto do parceiro (ex.: <code>ANA5</code>).</li>
   <li><b>Aqui:</b> digite o <b>mesmo nome do cupom</b> e os dados dele. Os links saem na hora.</li>
  </ol>
  <div class="kit-form">
   <div class="kit-cod"><input id="kCod" class="txtarea" placeholder="CUPOM (igual Hotmart)" maxlength="20" autocomplete="off"><span id="kCodSt"></span></div>
   <input id="kNome" class="txtarea" placeholder="Nome do parceiro" maxlength="60" autocomplete="off">
   <input id="kIg" class="txtarea" placeholder="@ do Instagram" maxlength="40" autocomplete="off">
   <input id="kZap" class="txtarea" placeholder="WhatsApp com DDD" inputmode="tel" maxlength="20" autocomplete="off">
  </div>
  <div class="kit-regra">
   <label>Tipo<select id="kTipo" class="txtarea"><option value="influenciador">Influenciador</option><option value="afiliado">Afiliado</option></select></label>
   <label>1ª mensalidade<span class="kit-pct"><input id="kPri" class="txtarea" type="number" min="0" max="100" step="0.5" value="50">%</span></label>
   <label>Renovações<span class="kit-pct"><input id="kRec" class="txtarea" type="number" min="0" max="100" step="0.5" value="7">%</span></label>
  </div>
  <details style="margin-top:8px"><summary style="cursor:pointer;font-size:12.5px;color:var(--dim)">Chave Pix (opcional — dá pra pôr depois)</summary>
   <input id="kPix" class="txtarea" style="margin-top:8px" placeholder="Chave Pix do parceiro" maxlength="80"></details>
  <label class="kit-ok" style="margin-top:10px;display:flex"><input type="checkbox" id="kCupomOk"> Já criei esse cupom na Hotmart</label>
  <button class="btn go block" id="kCriar" style="margin-top:10px">Gerar os links</button>
  <p class="nota">Regra padrão de todo parceiro novo: 50% na 1ª mensalidade e 7% nas renovações. Dá pra ajustar aqui antes de gerar; depois, só o Rick muda. Quem entra pelo link fica com o parceiro na conta, mesmo se assinar em outro celular ou no computador.</p>
 </div>
 ${KIT_NOVO?`<h2 class="sec">Links prontos · ${esc(KIT_NOVO.nome)}</h2>${kitCardHTML(KIT_NOVO,true)}`:""}
 <h2 class="sec">Parceiros (${PKIT.length})${semCupom?` <span class="pill warn" style="margin-left:6px">${semCupom} sem cupom na Hotmart</span>`:""}</h2>
 <div class="box pad">
  <input id="kBusca" class="txtarea" placeholder="Buscar por nome, código ou @" value="${esc(KIT_BUSCA)}">
  <div id="kLista">${lista.length?lista.map(p=>kitCardHTML(p,false)).join(""):'<div class="vazio">Nenhum parceiro'+(KIT_BUSCA?" com essa busca":" ainda")+'.</div>'}</div>
 </div>`;
}
let kitTimer=null;
function ligarKit(el){
 const nome=el.querySelector("#kNome"), cod=el.querySelector("#kCod"), st=el.querySelector("#kCodSt");
 let codTocado=false;
 const checar=()=>{clearTimeout(kitTimer); const c=cod.value.toUpperCase().replace(/[^A-Z0-9]/g,""); cod.value=c;
  if(c.length<3){st.textContent="";st.className="";return;}
  st.textContent="checando…"; st.className="";
  kitTimer=setTimeout(async()=>{const {data,error}=await sb.rpc("crm_parceiro_codigo_livre",{p_code:c});
   if(cod.value!==c) return;
   if(error){st.textContent="";return;}
   st.textContent=data?"livre ✓":"já existe"; st.className=data?"ok":"bad";},350);};
 if(nome) nome.oninput=()=>{ if(!codTocado){ cod.value=sugerirCodigo(nome.value); checar(); } };
 if(cod) cod.oninput=()=>{codTocado=true; checar();};
 const bt=el.querySelector("#kCriar");
 if(bt) bt.onclick=async()=>{
  const n=nome.value.trim(), c=cod.value.trim();
  if(c.length<3){ toast("Digite o nome do cupom (3 letras ou mais)"); cod.focus(); return; }
  if(!n){ toast("Põe o nome do parceiro"); nome.focus(); return; }
  const pri=Number(el.querySelector("#kPri").value), rec=Number(el.querySelector("#kRec").value);
  if(!(pri>=0&&pri<=100&&rec>=0&&rec<=100)){ toast("Percentual entre 0 e 100"); return; }
  if(pri<rec){ toast("A 1ª mensalidade não pode pagar menos que a renovação"); return; }
  const cupomOk=el.querySelector("#kCupomOk").checked;
  if(!cupomOk && !confirm("O cupom "+c+" ainda não foi criado na Hotmart? Os links funcionam e a comissão conta, mas o desconto só aparece no checkout depois que o cupom existir. Gerar mesmo assim?")) return;
  bt.disabled=true; bt.textContent="Gerando…";
  const {data,error}=await sb.rpc("crm_parceiro_criar",{p_nome:n,p_code:c,p_whatsapp:el.querySelector("#kZap").value||null,p_instagram:el.querySelector("#kIg").value||null,p_pix:(el.querySelector("#kPix")||{}).value||null,p_tipo:el.querySelector("#kTipo").value,p_pct_primeira:pri,p_pct_recorrente:rec});
  bt.disabled=false; bt.textContent="Gerar os links";
  if(error){ toast(error.message); return; }
  if(cupomOk){ const r2=await sb.rpc("crm_parceiro_cupom_ok",{p_code:data.code,p_ok:true}); if(!r2.error) data.cupom_hotmart_ok=true; }
  KIT_NOVO=data; PKIT=[data].concat(PKIT.filter(p=>p.code!==data.code));
  toast("Links gerados"); renderParceiros();
  recarregarAfiliados();
  const nv=document.querySelector(".kit.novo"); if(nv) nv.scrollIntoView({behavior:"smooth",block:"center"});
 };
 el.querySelectorAll("[data-kit-abrir]").forEach(b=>b.onclick=()=>{KIT_ABERTO=KIT_ABERTO===b.dataset.kitAbrir?"":b.dataset.kitAbrir; renderParceiros();});
 const busca=el.querySelector("#kBusca");
 if(busca) busca.oninput=()=>{KIT_BUSCA=busca.value; const pos=busca.selectionStart; renderParceiros(); const b2=document.getElementById("kBusca"); if(b2){b2.focus(); b2.setSelectionRange(pos,pos);}};
 const achar=c=>PKIT.find(p=>p.code===c)||(KIT_NOVO&&KIT_NOVO.code===c?KIT_NOVO:null);
 el.querySelectorAll("[data-kit-msg]").forEach(b=>b.onclick=async()=>{const p=achar(b.dataset.kitMsg); if(!p)return;
  try{await navigator.clipboard.writeText(kitMsg(p)); toast("Mensagem copiada");}catch(e){toast("Não deu pra copiar");}});
 el.querySelectorAll("[data-cupom]").forEach(cb=>cb.onchange=async()=>{
  const {error}=await sb.rpc("crm_parceiro_cupom_ok",{p_code:cb.dataset.cupom,p_ok:cb.checked});
  if(error){ toast(error.message); cb.checked=!cb.checked; return; }
  PKIT.forEach(p=>{if(p.code===cb.dataset.cupom)p.cupom_hotmart_ok=cb.checked;}); if(KIT_NOVO&&KIT_NOVO.code===cb.dataset.cupom) KIT_NOVO.cupom_hotmart_ok=cb.checked;
  toast(cb.checked?"Cupom marcado como criado":"Cupom desmarcado"); renderParceiros();
 });
 el.querySelectorAll("[data-kit-zap]").forEach(b=>b.onclick=async()=>{
  const z=prompt("WhatsApp do parceiro (com DDD):"); if(!z) return;
  const {error}=await sb.rpc("crm_parceiro_contato",{p_code:b.dataset.kitZap,p_whatsapp:z,p_instagram:null});
  if(error){ toast(error.message); return; }
  PKIT=(await chamar("crm_parceiros_kit"))||PKIT; toast("WhatsApp salvo"); renderParceiros();
 });
}
const ligarCopiar=el=>el.querySelectorAll("[data-copiar-link]").forEach(b=>b.onclick=async()=>{
   try{await navigator.clipboard.writeText(b.dataset.copiarLink);toast("Copiado");}catch(e){toast("Copie da tela");}});
function renderParceiros(){
 const el=document.getElementById("p-parceiros"); if(!el)return;
 el.innerHTML=kitHTML(); ligarKit(el); ligarCopiar(el);
}
/* aba Afiliados (09/10): antes ficava escondida no fim de Parceiros e só pro dono */
/* VANT Indica (30/11/2026): a segunda visão da aba, em crm-indica.js (indicadores, saques, alertas, kit) */
let AFIL_VISAO="antigos";
function renderAfiliados(){
 const el=document.getElementById("p-afiliados"); if(!el)return;
 const troca=`<div style="display:flex;gap:6px;margin-bottom:10px"><button class="btn ${AFIL_VISAO==="antigos"?"win":"ghost"}" data-afil-visao="antigos">Afiliados e influenciadores</button><button class="btn ${AFIL_VISAO==="indica"?"win":"ghost"}" data-afil-visao="indica">VANT Indica</button></div>`;
 if(AFIL_VISAO==="indica" && window.CRMIndica){
  el.innerHTML=troca+'<div id="p-indica"></div>';
  window.CRMIndica.render(el.querySelector("#p-indica"),{sb,toast,esc,brl});
 } else {
  el.innerHTML=troca+afiliadosHTML(); ligarAfiliados(el); ligarCopiar(el);
 }
 el.querySelectorAll("[data-afil-visao]").forEach(b=>b.addEventListener("click",()=>{AFIL_VISAO=b.dataset.afilVisao; renderAfiliados();}));
}


/* ===== TELA COMISSÕES · time comercial (03/11/2026, Rick) =====
   "Ver as vendas do nosso time comercial e já saber quanto vamos pagar pra cada um".
   A conta mora no banco (crm_equipe_comissoes): 1ª cobrança paga depois que o vendedor
   assumiu o cartão (não renovação), valor líquido, 30% lead próprio / código de sócio,
   10% lead de influenciador. Paga todo dia 10 o mês anterior. Vendedor vê só o dele. */
let MES_EQ=mesAtual(), EQ=[];
async function recarregarEquipe(){ EQ=(await chamar("crm_equipe_comissoes",{p_mes:MES_EQ}))||[]; mostrarProblemas(); renderComissoes(); }
const dataBR=iso=>{const [a,m,d]=String(iso||"").split("-");return d&&m?d+"/"+m:"";};
function comissoesHTML(){
 const mes=esc(mesNome(MES_EQ)), dono=ehDono();
 const soma=k=>EQ.reduce((a,p)=>a+(+p[k]||0),0);
 const pagarEm=EQ[0]?.pagar_em||"";
 const totCom=soma("comissao"), totPago=soma("pago"), totFalta=Math.max(0,totCom-totPago);
 const origem=r=>!r?"lead próprio":esc(r);
 const stPill=it=>it.status==="cancelada"?`<span class="pill bad">reembolsada</span>`
   :it.status==="sem_pagamento"?`<span class="pill">fechou · ainda não pagou</span>`:"";
 const linha=p=>{
  const falta=Math.max(0,(+p.comissao||0)-(+p.pago||0)), itens=p.itens||[];
  const ini=String(p.nome||"?").trim().charAt(0).toUpperCase();
  return `<div class="afil" data-eq="${esc(p.user_id)}">
   <div class="afil-h" style="display:flex;align-items:center;gap:10px">
    <span class="eq-av">${/^https:\/\//.test(p.avatar||"")?`<img src="${esc(p.avatar)}" alt="">`:esc(ini)}</span>
    <b>${esc(String(p.nome).split(/\s+/).slice(0,2).join(" "))}</b>
    <span class="pill">${p.vendas} venda${+p.vendas===1?"":"s"} em ${mes}</span>
    <span class="pill" style="margin-left:auto;${falta>0.009?"color:var(--warn);border-color:var(--warn)":""}">${falta>0.009?"a pagar "+brl(falta)+" · "+dataBR(p.pagar_em):(+p.comissao>0?"pago":"sem comissão")}</span>
   </div>
   <div class="afil-g" style="grid-template-columns:repeat(3,1fr)">
    <div class="afil-n"><span>Comissão · ${mes}</span><b class="num" style="color:var(--c1)">${brl(p.comissao)}</b><i>paga em ${dataBR(p.pagar_em)}</i></div>
    <div class="afil-n"><span>Vendido (líquido)</span><b class="num">${brl(p.liquido)}</b><i>1ª cobrança de cada cliente</i></div>
    <div class="afil-n"><span>Já pago</span><b class="num">${brl(p.pago)}</b><i>${(p.pagamentos||[]).map(g=>esc(g.em)+" · "+brl(g.valor)).join(" · ")||"nenhum pagamento"}</i></div>
   </div>
   ${itens.length?`<div style="overflow-x:auto;margin-top:10px"><table class="tabela eq-t">
    <thead><tr><th>Cliente</th><th class="eq-x">Pagou</th><th>Origem</th><th class="n">Líquido</th><th class="n eq-x">%</th><th class="n">Comissão</th></tr></thead>
    <tbody>${itens.map(it=>`<tr${it.status!=="valida"?' style="opacity:.6"':""}>
     <td>${esc(String(it.cliente).split(/\s+/).slice(0,2).join(" "))} ${stPill(it)}</td>
     <td class="eq-x">${esc(it.pago_em||"—")}</td><td>${origem(it.ref)}</td>
     <td class="n">${it.liquido!=null?brl(it.liquido):"—"}</td><td class="n eq-x">${(+it.pct||0)}%</td>
     <td class="n" style="font-weight:700;color:var(--c1)">${+it.comissao>0?brl(it.comissao):"—"}</td></tr>`).join("")}</tbody></table></div>`
    :`<p class="nota" style="margin-top:8px">Nenhuma venda fechada em ${mes}.</p>`}
   ${dono?`<div class="afil-f"><button class="btn ghost" data-eq-pagar style="padding:7px 11px;margin-left:auto">Registrar pagamento</button></div>
   <div class="afil-pg" hidden>
    <input class="txtarea" style="min-height:0" type="number" step="0.01" min="0.01" data-pg-valor value="${falta>0?falta.toFixed(2):""}" placeholder="Valor pago (R$)">
    <input class="txtarea" style="min-height:0" data-pg-obs placeholder="Obs. / ID do Pix">
    <button class="btn go" data-pg-ok>Confirmar ${mes}</button>
    <button class="btn ghost" data-pg-nao>Cancelar</button>
   </div>`:""}
  </div>`;};
 return `
 <h2 class="sec">${dono?"Time comercial":"Sua comissão"} · ${mes}</h2>
 <div class="box pad">
  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
   <button class="btn ghost" id="eqMesAnt" style="padding:6px 10px">‹</button>
   <b style="min-width:70px;text-align:center">${mes}</b>
   <button class="btn ghost" id="eqMesProx" style="padding:6px 10px" ${MES_EQ>=mesAtual()?"disabled":""}>›</button>
   ${dono&&EQ.length?`<span style="font-size:12px;color:var(--dim);margin-left:auto">${soma("vendas")} vendas · comissão <b>${brl(totCom)}</b> · paga <b>${brl(totPago)}</b> ·
    <b style="color:var(--${totFalta>0.009?"warn":"c2"})">${totFalta>0.009?"a pagar "+brl(totFalta)+" em "+dataBR(pagarEm):"tudo pago"}</b></span>`:""}
  </div>
  ${EQ.length?EQ.map(linha).join(""):`<div class="vazio"><strong>Ninguém no time comercial ainda</strong>Quem estiver ativo na equipe do CRM aparece aqui.</div>`}
  <p class="nota">Como é calculado: cada cliente que o vendedor fechou (cartão "ganho" com ele de responsável) conta pela
  <b>1ª cobrança paga depois que ele assumiu</b> (renovação não conta), no <b>valor líquido</b> que caiu pra VANT.
  <b>30%</b> quando o lead é dele ou veio de código de sócio (RICK5, MOHAMED34, ORBIS5); <b>10%</b> quando veio do link de um influenciador ou afiliado.
  Reembolso ou chargeback zera a comissão sozinho (vale a próxima cobrança, se tiver). A venda entra no mês da cobrança e é <b>paga no dia 10 do mês seguinte</b>.</p>
 </div>`;
}
function renderComissoes(){
 const el=document.getElementById("p-comissoes"); if(!el)return;
 el.innerHTML=comissoesHTML();
 const a=document.getElementById("eqMesAnt"), p=document.getElementById("eqMesProx");
 if(a) a.onclick=()=>{MES_EQ=mesMais(MES_EQ,-1); recarregarEquipe();};
 if(p) p.onclick=()=>{MES_EQ=mesMais(MES_EQ,1); recarregarEquipe();};
 el.querySelectorAll("[data-eq-pagar]").forEach(b=>b.onclick=()=>{const c=b.closest(".afil").querySelector(".afil-pg"); c.hidden=!c.hidden; if(!c.hidden) c.querySelector("[data-pg-valor]").focus();});
 el.querySelectorAll("[data-pg-nao]").forEach(b=>b.onclick=()=>{b.closest(".afil-pg").hidden=true;});
 el.querySelectorAll("[data-pg-ok]").forEach(b=>b.onclick=async()=>{
  const box=b.closest(".afil"), uid=box.dataset.eq, v=+box.querySelector("[data-pg-valor]").value, obs=box.querySelector("[data-pg-obs]").value;
  const nome=(EQ.find(x=>x.user_id===uid)||{}).nome||"vendedor";
  if(!(v>0)){ toast("Informe o valor pago"); return; }
  if(!confirm("Registrar pagamento de "+brl(v)+" para "+nome+" ("+mesNome(MES_EQ)+")?")) return;
  b.disabled=true;
  const {error}=await sb.rpc("crm_equipe_pagar",{p_user:uid,p_mes:MES_EQ,p_valor:v,p_obs:obs});
  if(error){ toast(error.message); b.disabled=false; return; }
  toast("Pagamento registrado"); await recarregarEquipe();
 });
}


/* ===== abas ===== */
function aplicarPapel(){
 document.querySelectorAll('[data-tab="parceiros"]').forEach(b=>b.hidden=false);
 /* aba Admin (18/10): tudo que era admin no app. Só pra quem é admin (orbis_papel='admin'). */
 document.querySelectorAll('[data-tab="admin"]').forEach(b=>b.hidden=!ehDono());
 const av=document.getElementById("quemSou");
 if(av) av.title = ehDono()? "Dono — vê tudo" : "Comercial — sem faturamento; gera os links e manda o kit dos parceiros";
}
function aba(t){
 document.querySelectorAll("[data-tab]").forEach(b=>b.setAttribute("aria-selected",b.dataset.tab===t));
 ["hoje","alertas","esteiras","metricas","parceiros","afiliados","comissoes","admin"].forEach(k=>{const el=document.getElementById("p-"+k); if(el) el.hidden=k!==t;});
 if(t==="metricas"&&!PERIODO) carregarPeriodo();
}
document.querySelectorAll("[data-tab]").forEach(b=>{
 b.onclick=()=>{aba(b.dataset.tab);render();window.scrollTo({top:0});};});
function render(){renderHoje();renderAlertas();renderEsteiras();renderMetricas();}
/* ===== LOGIN + BOOT ===== */
async function depoisDoLogin(){
  const {data:podeCrm, error:errAcesso}=await sb.rpc("is_orbis_crm");
  if(errAcesso){ erroLogin("Entrou, mas não consegui checar a permissão: "+errAcesso.message+". Tente de novo."); return; }
  if(podeCrm!==true){ erroLogin("Você entrou, mas essa conta não está liberada pro CRM (só admin e comercial). Peça ao Rick pra liberar seu CPF."); await sb.auth.signOut(); return; }
  const {data:papel}=await sb.rpc("orbis_papel");
  PAPEL = papel || "comercial";
  try{ await carregarEquipe(); }catch(e){ PROBLEMAS.push("equipe: "+(e.message||e)); }
  const {data:{user}}=await sb.auth.getUser();
  await mostrarQuemSou(user);
  document.getElementById("telaLogin").hidden=true;
  document.getElementById("app").hidden=false;
  document.getElementById("carregando").hidden=false;
  await Promise.all([chamar("crm_sync_upgrade"), chamar("crm_sync_resgate")]);   // Upgrade: assinantes novos no Dia 1 · Resgate: quem assinou vai pra Assinou
  try{ await carregarTudo(); ULTIMA_CARGA=Date.now(); }
  catch(e){ PROBLEMAS.push("carregamento: "+(e.message||e)); mostrarProblemas(); }
  try{ aplicarPapel(); render(); renderParceiros(); renderAfiliados(); recarregarEquipe(); }
  catch(e){ PROBLEMAS.push("desenho da tela: "+(e.message||e)); mostrarProblemas(); }
  /* aba Admin: crm-admin.js + seções (crm-admin-*.js). Recebe o mesmo cliente logado. */
  if(ehDono() && window.CRMAdmin){
    try{ window.CRMAdmin.iniciar({sb, papel:PAPEL, user}); }
    catch(e){ PROBLEMAS.push("aba admin: "+(e.message||e)); mostrarProblemas(); }
  }
  document.getElementById("carregando").hidden=true;
}
/* 22/10/2026: o topo mostra a foto e o nome de quem entrou (Rick, Mohamed, Yan, Paulo, Rayane),
   em vez de "D"/"C". Sem foto: a inicial do nome. */
async function mostrarQuemSou(user){
  const q=document.getElementById("quemSou"), n=document.getElementById("quemNome");
  let nome="", foto="";
  try{
    const {data}=await sb.from("profiles").select("nickname,avatar_url").eq("user_id",user?.id).maybeSingle();
    nome=String(data?.nickname||"").trim(); foto=String(data?.avatar_url||"");
  }catch(e){ /* sem perfil: fica a inicial */ }
  const primeiro=(nome.split(/\s+/)[0]||"Equipe");
  const papel=ehDono()?"admin":"comercial";
  q.textContent="";
  if(/^https:\/\//.test(foto)){
    const img=document.createElement("img"); img.src=foto; img.alt=primeiro;
    img.style.cssText="width:100%;height:100%;object-fit:cover";
    img.onerror=()=>{ img.remove(); q.textContent=primeiro.charAt(0).toUpperCase(); };
    q.appendChild(img);
  } else q.textContent=primeiro.charAt(0).toUpperCase();
  q.title=(nome||primeiro)+" · "+papel;
  if(n){ n.textContent=""; const b=document.createElement("b"); b.textContent=primeiro; const sp=document.createElement("span");
    sp.textContent=papel; sp.style.cssText="color:var(--faint);font-size:10.5px"; n.append(b,sp); }
}
function erroLogin(t, andamento){ const e=document.getElementById("erroLogin"); e.className=andamento?"andamento":""; e.textContent=t||""; }
function botaoLogin(travado, texto){ const b=document.getElementById("btEntrar"); b.disabled=!!travado; b.textContent=texto||"Entrar"; }
/* traduz o erro do Supabase pra algo que a pessoa consiga agir em cima */
function explicaErro(error){
  const m=String(error?.message||error||"").toLowerCase();
  if(m.includes("invalid login credentials")) return "CPF ou senha incorretos. É a MESMA senha do app Vant. Se esqueceu, peça ao Rick pra redefinir no painel.";
  if(m.includes("email not confirmed")) return "Essa conta ainda não foi confirmada. Fale com o Rick.";
  if(m.includes("too many") || m.includes("rate limit")) return "Muitas tentativas seguidas. Espere 1 minuto e tente de novo.";
  if(m.includes("failed to fetch") || m.includes("network") || m.includes("load failed")) return "Sem conexão com o servidor. Verifique a internet e tente de novo.";
  return "Não foi possível entrar: " + (error?.message||error);
}
function resolverLogin(v){ v=String(v||"").trim();
  if(v.includes("@")) return v; const d=v.replace(/\D/g,""); return d?d+"@orbis.internal":v; }
window.__crmPronto=true; botaoLogin(false,"Entrar"); erroLogin("");
document.getElementById("btEntrar").onclick=async()=>{
  erroLogin("");
  const email=resolverLogin(document.getElementById("inEmail").value);
  const senha=document.getElementById("inSenha").value;
  if(!email||!senha){ erroLogin("Preencha CPF (ou e-mail) e senha."); return; }
  botaoLogin(true,"Entrando…"); erroLogin("Conferindo CPF e senha…", true);
  try{
    // E-mail da equipe (ex.: rayane@vantapp.com.br) é o do perfil: o servidor confere a senha e devolve o login interno.
    let loginEmail=email;
    if(email.includes("@") && !email.toLowerCase().endsWith("@orbis.internal")){
      const {data:interno}=await sb.rpc("resolve_login_email",{p_email:email,p_password:senha});
      if(interno) loginEmail=String(interno);
    }
    const {error}=await sb.auth.signInWithPassword({email:loginEmail,password:senha});
    if(error){ erroLogin(explicaErro(error)); botaoLogin(false,"Entrar"); return; }
    erroLogin("Senha certa. Abrindo o CRM…", true);
    await depoisDoLogin();
  }catch(e){ erroLogin(explicaErro(e)); }
  finally{ botaoLogin(false,"Entrar"); }
};
["inEmail","inSenha"].forEach(id=>document.getElementById(id).addEventListener("keydown",e=>{if(e.key==="Enter")document.getElementById("btEntrar").click();}));
document.getElementById("btSair").onclick=async()=>{ await sb.auth.signOut(); location.reload(); };
let ATUALIZANDO=false, ULTIMA_CARGA=0;
async function atualizar(silencioso){
  if(ATUALIZANDO) return; ATUALIZANDO=true;
  const cartaoAtual=atual()?.cartaoId, drawerAberto=document.getElementById("drawer").dataset.on==="1";
  const cartaoAberto=drawerAberto?byId(+(document.getElementById("drawer").dataset.id||-1))?.cartaoId:null;
  if(!silencioso) document.getElementById("carregando").hidden=false;
  try{
    if(!silencioso){ await Promise.all([chamar("crm_sync"), chamar("crm_sync_base"), chamar("crm_sync_upgrade"), chamar("crm_sync_resgate")]); }
    await carregarTudo();
    // mantém a pessoa que estava na tela, mesmo que a ordem tenha mudado
    if(cartaoAtual){ const i=fila().findIndex(x=>x.cartaoId===cartaoAtual); if(i>=0){S.pos=i;salvar();} }
    render(); renderParceiros(); renderAfiliados();
    if(cartaoAberto){ const f=FICHAS.find(x=>x.cartaoId===cartaoAberto); if(f) abrir(f.id); }
    ULTIMA_CARGA=Date.now(); if(!silencioso) toast("Atualizado");
  }catch(e){ PROBLEMAS.push("atualizar: "+(e.message||e)); mostrarProblemas(); }
  document.getElementById("carregando").hidden=true; ATUALIZANDO=false;
}
document.getElementById("btAtualizar").onclick=()=>atualizar(false);
setInterval(()=>{ if(!document.hidden && !document.getElementById("app").hidden) atualizar(true); }, 5*60*1000);
document.addEventListener("visibilitychange",()=>{
  if(!document.hidden && !document.getElementById("app").hidden && Date.now()-ULTIMA_CARGA>2*60*1000) atualizar(true);
});
(async()=>{ const {data:{session}}=await sb.auth.getSession(); if(session) await depoisDoLogin(); })();

})().catch((e) => {
  const el = document.getElementById("erroLogin");
  if (el) { el.className = ""; el.textContent = "O CRM falhou ao iniciar: " + ((e && e.message) || e) + ". Recarregue a página; se continuar, avise o Rick."; }
  const b = document.getElementById("btEntrar");
  if (b) { b.disabled = false; b.textContent = "Recarregar"; b.onclick = () => location.reload(); }
  console.error(e);
});
