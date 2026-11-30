import { Navigate } from "react-router-dom";
import BackButton from "@/shared/components/back-button";
import { SkeletonList } from "@/shared/components/skeletons";
import { useIndicaKit, useIndicaPainel } from "../api/use-indica";
import { KitLista } from "../components/kit-lista";

export default function KitPage() {
  const painel = useIndicaPainel();
  const participa = painel.data?.participa === true;
  const kit = useIndicaKit(participa);
  if (painel.data && !participa) return <Navigate to="/indica" replace />;
  return (
    <div className="max-w-md mx-auto pb-8 space-y-4">
      <BackButton />
      <div>
        <span className="text-[11px] font-extrabold tracking-[0.16em] text-primary">VANT INDICA</span>
        <h1 className="text-[22px] font-bold">Kit de divulgação</h1>
        <p className="text-sm text-muted-foreground">Materiais oficiais da VANT para você compartilhar com o seu link.</p>
      </div>
      {(painel.isLoading || kit.isLoading) && <SkeletonList />}
      {kit.isError && <p className="text-sm text-muted-foreground">Não deu pra carregar os materiais agora.</p>}
      {painel.data?.participa === true && kit.data && <KitLista itens={kit.data} link={painel.data.link} />}
    </div>
  );
}
