import { useState } from "react";
import BackButton from "@/shared/components/back-button";
import { SkeletonCard } from "@/shared/components/skeletons";
import { Button } from "@/shared/ui/button";
import { useIndicaPainel } from "../api/use-indica";
import { Apresentacao } from "../components/apresentacao";
import { Desempenho } from "../components/desempenho";
import { Historico } from "../components/historico";
import { LinkCard } from "../components/link-card";
import { SaldoCard } from "../components/saldo-card";
import { SaqueFolha } from "../components/saque-folha";
import { Simulador } from "../components/simulador";
import type { PainelParticipante } from "../types";

function PainelAfiliado({ p }: { p: PainelParticipante }) {
  const [sacar, setSacar] = useState(false);
  return (
    <div className="space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-extrabold tracking-[0.16em] text-primary">VANT INDICA</span>
          <h1 className="text-[22px] font-bold">Ganhe indicando</h1>
        </div>
        <span className="text-xs font-bold text-muted-foreground border border-border rounded-full px-2.5 py-1.5 tabular-nums">{p.vant_id}</span>
      </div>
      {p.bloqueado && <p role="alert" className="rounded-xl border border-destructive/40 p-3 text-sm">Sua participação está suspensa. Fale com a equipe VANT.</p>}
      {!p.ativo && !p.bloqueado && (
        <p className="rounded-xl border border-border p-3 text-sm text-muted-foreground">Sua assinatura está inativa: novas indicações não geram comissão até você assinar de novo. O que você já ganhou continua seu e pode ser sacado.</p>
      )}
      <SaldoCard p={p} onSacar={() => setSacar(true)} />
      <LinkCard link={p.link} />
      <Desempenho funil={p.funil} />
      <Simulador precos={p.regras.precos} pct={p.regras.pct} />
      <Historico p={p} />
      <SaqueFolha p={p} aberto={sacar} onFechar={() => setSacar(false)} />
    </div>
  );
}

export default function IndicaPage() {
  const q = useIndicaPainel();
  return (
    <div className="max-w-md mx-auto pb-8 space-y-4">
      <BackButton />
      {q.isLoading && <div className="space-y-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>}
      {q.isError && (
        <div className="rounded-xl border border-border p-4 space-y-3">
          <p className="text-sm">Não deu pra abrir o VANT Indica agora.</p>
          <Button variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button>
        </div>
      )}
      {q.isSuccess && !q.data && <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">O VANT Indica ainda não está disponível para a sua conta.</p>}
      {q.data?.participa === false && <Apresentacao painel={q.data} />}
      {q.data?.participa === true && <PainelAfiliado p={q.data} />}
    </div>
  );
}
