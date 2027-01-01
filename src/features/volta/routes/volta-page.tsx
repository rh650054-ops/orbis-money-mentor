/* /volta: where the card of Início and the notices open. Full screen, without the bottom bar. */
import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useConstanciaQuery } from "@/features/constancia";
import { avisar } from "@/shared/lib/avisar";
import { useMetaDeHoje, useResponderVolta, useVolta, type RespostaVolta } from "../api/use-volta";
import { BoaParada } from "../components/boa-parada";
import { OutroDia } from "../components/outro-dia";
import { QuandoVolta } from "../components/quando-volta";
import { podeReceber, useAvisoDeVolta } from "../lib/use-aviso-de-volta";

export default function VoltaPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { data: v, isLoading } = useVolta(user?.id);
  const meta = useMetaDeHoje(user?.id);
  const constancia = useConstanciaQuery(user?.id);
  const responder = useResponderVolta(user?.id);
  const aviso = useAvisoDeVolta(user?.id, v);
  const [escolhendo, setEscolhendo] = useState(false);

  if (!loading && !user) return <Navigate to="/auth" replace />;
  if (loading || isLoading) return <div className="fixed inset-0 bg-black" aria-busy="true" />;
  // sold today, switched off or opened from an old notice: nothing to ask
  if (!v || v.parado === 0) return <Navigate to="/" replace />;

  const inicio = () => navigate("/", { replace: true });
  const mandar = (r: RespostaVolta, depois?: () => void) => responder.mutate(r, {
    onSuccess: () => depois?.(), onError: (e) => avisar.usuario("Não consegui salvar. Tenta de novo.", e, "volta: responder"),
  });
  if (v.parada) return <BoaParada v={v} salvando={responder.isPending} onInicio={inicio} onDesfazer={() => mandar({ tipo: "limpar" })} />;
  const mudando = v.volta != null && v.volta.dia > v.hoje;
  if (escolhendo || mudando) {
    return <OutroDia v={v} chama={v.tem_aviso || podeReceber(v)} salvando={responder.isPending}
      onVoltar={() => (mudando ? inicio() : setEscolhendo(false))}
      // the phone's question has to come from this tap
      onMarcar={(dia, hora) => { void aviso.pedirSemPrender(); mandar({ tipo: "dia", dia, hora }, inicio); }} />;
  }
  return <QuandoVolta v={v} diaria={meta} recorde={constancia.data?.recorde ?? 0} salvando={responder.isPending} onFechar={inicio}
    onHoje={() => navigate("/defcon")} onOutro={() => setEscolhendo(true)} onParada={() => mandar({ tipo: "parada" })} />;
}
