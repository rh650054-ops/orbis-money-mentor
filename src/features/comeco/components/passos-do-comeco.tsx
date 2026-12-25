/* Real sign-up, after the plan: day and hour -> notice -> home screen -> "Combinado". */
import { useState, type ReactNode } from "react";
import { avisar } from "@/shared/lib/avisar";
import { salvarHoraInicio, type PlanoCalculado } from "@/shared/onboarding/plano";
import { useGuardarAviso, useMarcarDia } from "../api/use-comeco";
import { temSuporte, type RespostaAviso } from "../lib/aviso";
import { guardarTextos, inscreverNoAviso, textosDoAviso } from "../lib/aviso-do-app";
import { curto, diaDeVenda, diasPraVender } from "../lib/dias";
import type { EstadoComeco } from "../types";
import { Combinado } from "./combinado";
import { DiaEHora } from "./dia-e-hora";
import { PedirAviso } from "./pedir-aviso";

export type SaidaDoComeco = "combinado" | "treino" | "agora" | "pulou";
interface Props {
  userId: string;
  estado: EstadoComeco;
  plano: PlanoCalculado;
  /** the "fixe na tela inicial" step of the current onboarding; null when the app is already installed */
  fixar: ((aoConcluir: () => void) => ReactNode) | null;
  onFim: (saida: SaidaDoComeco) => void;
}

export function PassosDoComeco({ userId, estado, plano, fixar, onFim }: Props) {
  const [passo, setPasso] = useState<"dia" | "aviso" | "fixar" | "combinado">(estado.combinado ? "combinado" : "dia");
  const marcar = useMarcarDia(userId);
  const guardar = useGuardarAviso(userId);
  const c = estado.combinado;
  const hoje = estado.hoje ?? "";
  const cadastro = estado.cadastro ?? hoje;
  const depoisDoAviso = () => setPasso(fixar ? "fixar" : "combinado");

  if (passo === "dia" || !c) {
    return <DiaEHora dias={diasPraVender(hoje, cadastro)} cadastro={cadastro} diaria={plano.diaria} data={null} hora={null} salvando={marcar.isPending}
      onAgora={() => onFim("agora")} onDepois={() => onFim("pulou")}
      onMarcar={(dia, hora) => marcar.mutate({ dia, hora }, {
        onSuccess: () => {
          void salvarHoraInicio(userId, hora);
          if (temSuporte() && estado.chave) setPasso("aviso"); else depoisDoAviso();
        },
        onError: (e) => avisar.usuario("Não consegui marcar seu dia. Tenta de novo.", e, "começo: marcar o dia"),
      })} />;
  }
  const d = diaDeVenda(hoje, c.dia);
  const textos = textosDoAviso(c.dia, c.hora, plano.diaria);
  const responder = async (): Promise<RespostaAviso> => {
    const r = await inscreverNoAviso(estado.chave);
    if (!r.endpoint) return r.resposta;
    await guardarTextos(textos);
    await guardar.mutateAsync(r.endpoint);
    return r.resposta;
  };
  if (passo === "aviso") {
    return <PedirAviso quando={`${d.quando === "amanhã" ? "amanhã" : d.semana} às ${c.hora}h`} aviso={textos.primeiro} pedir={responder} onResposta={depoisDoAviso} />;
  }
  if (passo === "fixar" && fixar) return <>{fixar(() => setPasso("combinado"))}</>;
  return <Combinado quando={`${d.semana[0]?.toUpperCase()}${d.semana.slice(1)} às ${c.hora}h.`} diaria={plano.diaria} horas={plano.horasDia} valorHora={plano.hora}
    testeAte={curto(estado.fim ?? c.dia)} temAviso={c.tem_aviso} onPronto={() => onFim("combinado")} onTreino={() => onFim("treino")} />;
}
