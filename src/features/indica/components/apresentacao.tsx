import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Handshake } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { toast } from "@/shared/hooks/use-toast";
import { formatCurrency } from "@/shared/lib/utils";
import { mensagemDoErro } from "../api/rpc";
import { useParticipar } from "../api/use-indica";
import type { PainelFora } from "../types";

/** Shown only while the seller has not joined: he came here on his own, from the Profile. */
export function Apresentacao({ painel }: { painel: PainelFora }) {
  const [aceito, setAceito] = useState(false);
  const participar = useParticipar();
  const pct = painel.regras?.pct ?? 30;
  const minimo = painel.regras?.saque_minimo ?? 50;

  if (painel.outro_contrato) {
    return <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Você já é parceiro da VANT com um contrato próprio. Suas comissões continuam no painel do seu contrato.</p>;
  }
  const entrar = () => {
    if (!painel.termos_versao) return;
    participar.mutate(painel.termos_versao, { onError: (e) => toast({ title: mensagemDoErro(e), variant: "destructive" }) });
  };

  return (
    <section className="space-y-5">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.16em] text-primary"><Handshake className="w-4 h-4" /> VANT INDICA · GANHE INDICANDO</span>
        <h1 className="text-2xl font-bold leading-tight">Você já sabe vender. Agora, ganhe indicando a VANT.</h1>
      </div>
      <div className="rounded-2xl border border-primary/45 bg-primary/10 p-5">
        <div className="text-[32px] font-extrabold text-primary">{pct}%</div>
        <p className="text-sm text-foreground/90 mt-1">do primeiro pagamento de cada novo assinante que vier pelo seu link</p>
      </div>
      <ul className="space-y-2 text-sm">
        {["Indicações ilimitadas", `Saque via Pix a partir de ${formatCurrency(minimo)}`, "Acompanhe cada indicação no painel"].map((t) => (
          <li key={t} className="flex items-center gap-2"><Check className="w-4 h-4 text-primary" /> {t}</li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        A comissão é liberada depois do prazo de reembolso. Descontos reduzem o valor. Não há comissão por cadastro, teste grátis, instalação ou avaliação, nem nas renovações.
      </p>
      {painel.pode_participar ? (
        <>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" />
            <span>Li e aceito os <Link to="/indica/termos" className="text-primary underline underline-offset-2">Termos do VANT Indica</Link>.</span>
          </label>
          <Button className="w-full h-12 font-extrabold" disabled={!aceito || participar.isPending} onClick={entrar}>
            {participar.isPending ? "Entrando…" : "QUERO COMEÇAR A GANHAR"}
          </Button>
        </>
      ) : (
        <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">O VANT Indica é para assinantes ativos. Quando sua assinatura estiver ativa, é só voltar aqui.</p>
      )}
    </section>
  );
}
