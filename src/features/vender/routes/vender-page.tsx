/* /verificar — the "Vender" tab, "Vendas Conectadas" (Rick, 18/10/2026; redesign 02/01/2027).
   With a bank: what entered today and the parts that add up to what was sold → last entries → 7 days →
   income proof → where you receive. Without one: the seller's own sale and the way to connect.
   Three cases: not Pro (showcase with the plans), Pro without bank, with bank. */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { SkeletonCard } from "@/shared/components/skeletons";
import { COR } from "@/shared/components/vant-ui";
import { useSubscription } from "@/hooks/useSubscription";
import { useVoltaDoCheckout } from "@/hooks/useVoltaDoCheckout";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { BancoExtra } from "@/components/conectar/PapelContas";
import { useBancosQuery } from "../api/use-bancos-query";
import { useConciliacaoQuery } from "../api/use-conciliacao-query";
import { useAtualizarAgoraMutation } from "../api/use-vender-mutations";
import { useLigarBanco } from "../api/use-ligar-banco";
import { useRetornoDoBanco } from "../api/use-retorno-do-banco";
import { useLeituraAoAbrir } from "../api/use-leitura-ao-abrir";
import type { DiaConc } from "../types";
import { diaDoHeroi, marcarSemLeitura } from "../lib/conciliacao";
import { dicasDoDia } from "../lib/dicas";
import { statusDoBanco } from "../lib/bancos";
import { Cabecalho } from "../components/cabecalho";
import { BancoDesconectado } from "../components/banco-desconectado";
import { HeroiCaiu } from "../components/heroi-caiu";
import { UltimasEntradas } from "../components/ultimas-entradas";
import { SemanaCard } from "../components/semana-card";
import { ComprovanteCard } from "../components/comprovante-card";
import { OndeRecebe } from "../components/onde-recebe";
import { GerenciarFolha } from "../components/gerenciar-folha";
import { HeroiSemBanco, SenhaSegura } from "../components/heroi-sem-banco";
import { ComoLigar, ExemploComBanco, OQueGanha } from "../components/por-que-ligar";
import { VitrinePro } from "../components/vitrine/vitrine-pro";
import { VitrineCortesia } from "../components/vitrine/vitrine-cortesia";
import { assinaEssencial, diasRestantesDeTeste, ultimoDiaComVenda } from "../lib/vitrine";
import { AvisoRenovacaoPix } from "@/features/renovacao";

export default function VenderPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const bancosQ = useBancosQuery(user?.id);
  const temBanco = (bancosQ.data?.bancos.length ?? 0) > 0;
  const concQ = useConciliacaoQuery(user?.id, !!bancosQ.data);
  const atualizar = useAtualizarAgoraMutation();
  const banco = useLigarBanco(temBanco);
  useRetornoDoBanco(!!user?.id);
  const [gerenciar, setGerenciar] = useState(false);
  useLeituraAoAbrir(bancosQ.data?.bancos);
  const { status: assinatura } = useSubscription(user?.id);
  const semPro = !!bancosQ.data && !bancosQ.data.pro.pro && !bancosQ.data.pro.liberado;
  // checkout opened from the showcase: when the Pro lands, the screen moves on to "connect your bank"
  useVoltaDoCheckout({
    ativo: semPro,
    verificar: () => bancosQ.refetch().then((r) => !!(r.data?.pro.pro || r.data?.pro.liberado)),
    aoLiberar: () => void bancosQ.refetch(),
  });

  const d = bancosQ.data;
  const pro = d?.pro;
  const hoje = concQ.data?.hoje ?? getBrazilDate();
  const essencial = assinaEssencial(assinatura);
  // the renewal Pix warning goes right under the title, in every case of the screen
  const cabecalho = (
    <>
      <Cabecalho verificado={pro?.verificado} pro={pro?.pro} assinaEssencial={essencial}
        diasDeTeste={diasRestantesDeTeste(assinatura.status, assinatura.graceUntil, hoje)} />
      <AvisoRenovacaoPix />
    </>
  );

  // without a bank the whole hero depends on the sales: wait for them instead of flashing "nothing sold"
  if (!user?.id || bancosQ.isLoading || !d || !pro || (!temBanco && concQ.isLoading)) {
    return <div className="max-w-md mx-auto flex flex-col gap-3">{cabecalho}<SkeletonCard /><SkeletonCard /><SkeletonCard /></div>;
  }

  const diaVendido = ultimoDiaComVenda(concQ.data?.dias ?? [], hoje);

  // A) not Pro yet: his own sale, the question the bank answers, and the plans
  if (semPro) {
    return (
      <div className="max-w-md mx-auto flex flex-col gap-4" style={{ color: COR.texto }}>
        {cabecalho}
        {/* 29/10: courtesy Pro without a paid bank → the bank alone, not the plans */}
        {pro.origem === "cortesia"
          ? <><HeroiSemBanco dia={diaVendido} hoje={hoje} chamada={null} /><VitrineCortesia email={user?.email} /><ExemploComBanco /><ComoLigar /><OQueGanha /></>
          : <VitrinePro dia={diaVendido} hoje={hoje} assinaEssencial={essencial} />}
      </div>
    );
  }

  // B) the bank is already in the plan: one goal only
  if (!temBanco) {
    return (
      <div className="max-w-md mx-auto flex flex-col gap-5" style={{ color: COR.texto }}>
        {cabecalho}
        {banco.precisaExtra && <BancoExtra usados={d.bancos.length} email={user.email} onFechar={banco.fecharExtra} />}
        <HeroiSemBanco dia={diaVendido} hoje={hoje} chamada={{ texto: "Ligar meu banco", nota: "Já vem no seu plano.", onClick: () => void banco.ligar(), carregando: banco.ligando }} />
        <SenhaSegura />
        <ExemploComBanco />
        <ComoLigar />
        <OQueGanha />
        <button type="button" onClick={() => void bancosQ.refetch()} className="text-[12px] font-extrabold underline underline-offset-4" style={{ color: COR.apagado }}>
          Já liguei e não apareceu? Conferir de novo
        </button>
      </div>
    );
  }

  // C) with bank
  // a sales bank waiting for the seller goes to the top; with none reading, the days since are unknown, not zero
  const deVenda = d.bancos.filter((b) => b.papel !== "pessoal");
  const parados = deVenda.filter((b) => statusDoBanco(b.status, b.last_synced_at).autorizar);
  const tudoParado = parados.length > 0 && parados.length === deVenda.length;
  const ultimaVenda = deVenda.map((b) => b.last_synced_at).filter((x): x is string => !!x).sort().pop() ?? null;
  const conc = concQ.data;
  const lidos = (l: DiaConc[]) => (tudoParado ? marcarSemLeitura(l, ultimaVenda) : l);
  const dias = lidos(conc?.dias ?? []);
  const heroi = conc ? lidos([diaDoHeroi(dias, conc.hoje)])[0] ?? null : null;
  const nomes = d.bancos.map((b) => b.institution_name);
  const atualizarAgora = () => atualizar.mutate();

  return (
    <div className="max-w-md mx-auto flex flex-col gap-5" style={{ color: COR.texto }}>
      {cabecalho}
      {parados.map((b) => <BancoDesconectado key={b.id} banco={b} ligando={banco.ligando} onAutorizar={() => void banco.ligar(b.item_id)} />)}
      {heroi && conc
        ? <HeroiCaiu semLeitura={tudoParado} dia={heroi} ehHoje={heroi.dia === conc.hoje} ultimaLeitura={tudoParado ? ultimaVenda : conc.ultima_leitura} bancos={nomes}
            dicas={dicasDoDia(heroi)} atualizando={atualizar.isPending} onAtualizar={atualizarAgora} />
        : <SkeletonCard />}
      {conc && heroi && <UltimasEntradas entradas={(conc.ultimas ?? []).filter((e) => e.dia === heroi.dia)} />}
      {conc && <SemanaCard dias={dias} hoje={conc.hoje} />}
      <ComprovanteCard />
      {banco.precisaExtra && <BancoExtra usados={d.bancos.length} email={user.email} onFechar={banco.fecharExtra} />}
      <OndeRecebe bancos={d.bancos} ligando={banco.ligando} onLigar={() => void banco.ligar()}
        onAbrir={() => setGerenciar(true)} onAutorizar={(b) => void banco.ligar(b.item_id)} />
      {d.cobraPix && (
        <button type="button" onClick={() => navigate("/cobrar")}
          className="group flex items-center gap-3 rounded-2xl p-4 text-left transition-colors active:bg-white/[.04]"
          style={{ background: COR.card, border: `1px solid ${COR.borda}` }}>
          <span className="flex-1 min-w-0">
            <span className="block text-[14px] font-extrabold">Cobrar quem ficou devendo</span>
            <span className="block text-[12px] mt-0.5" style={{ color: COR.apagado }}>A Vant gera o Pix e abre seu WhatsApp.</span>
          </span>
          <ChevronRight className="w-5 h-5 transition-transform group-active:translate-x-[2px]" style={{ color: COR.apagado }} />
        </button>
      )}

      <GerenciarFolha aberta={gerenciar} onFechar={() => setGerenciar(false)} bancos={d.bancos} contas={d.contas}
        atualizando={atualizar.isPending} onAtualizar={atualizarAgora} />
    </div>
  );
}
