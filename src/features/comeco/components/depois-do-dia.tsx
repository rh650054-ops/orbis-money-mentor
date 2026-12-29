/* After "Finalizar dia" of a new account: at most one screen a day, then the app goes on as always. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ALVO_IOS } from "@/shared/lib/alvo";
import { podeMostrarAssinatura } from "@/shared/lib/cobranca-loja";
import { useComeco, useResumoDoComeco } from "../api/use-comeco";
import { telaDepoisDoDia } from "../lib/fechamento";
import { guardarLugar, jaViuDepoisDoDia, lugarGuardado, marcarDepoisDoDia, testados } from "../lib/memoria";
import { useAvisos } from "../lib/use-avisos";
import { usePlanoSalvo } from "../lib/use-plano-salvo";
import { Casca } from "./casca";
import { Dia1Feito, MelhorHora } from "./dia-feito";
import { OfertaPrincipal, UltimoDia } from "./ofertas";

const ESPERA_MAX = 5000;

interface Props { userId: string; /** the "fixe na tela inicial" step; null when already installed */ fixar: ((aoConcluir: () => void) => ReactNode) | null; onSair: () => void }

export function DepoisDoDia({ userId, fixar, onSair }: Props) {
  const navigate = useNavigate();
  const { data: resumo, isFetching } = useResumoDoComeco(userId);
  const { data: estado } = useComeco(userId);
  const plano = usePlanoSalvo(userId);
  const diaria = plano.data?.diaria ?? 0;
  const avisos = useAvisos(userId, estado, diaria);
  const [oferta, setOferta] = useState(false);
  const [fixando, setFixando] = useState(false);
  const [desistiu, setDesistiu] = useState(false);
  // decided once: buying or changing something on the way does not swap the screen
  const tela = useRef<ReturnType<typeof telaDepoisDoDia> | undefined>(undefined);
  const carregando = isFetching || plano.isLoading;
  if (tela.current === undefined && !carregando) {
    tela.current = !resumo || jaViuDepoisDoDia(userId, resumo.hoje) ? null : telaDepoisDoDia(resumo);
  }
  // the iPhone shows the same offers with Apple's plans (./ofertas.ios); the bank preview is a page of the site
  const vende = ALVO_IOS || podeMostrarAssinatura();
  const t = tela.current;
  const nada = desistiu || t === null || (t === "ultimo" && !vende);
  const sair = useRef(onSair);
  sair.current = onSair;

  useEffect(() => { const id = window.setTimeout(() => { if (tela.current === undefined) setDesistiu(true); }, ESPERA_MAX); return () => window.clearTimeout(id); }, []);
  useEffect(() => { if (nada) sair.current(); }, [nada]);
  const hoje = resumo?.hoje;
  const lugar = resumo?.lugar ?? null;
  useEffect(() => { if (t && hoje) { marcarDepoisDoDia(userId, hoje); guardarLugar(userId, lugar); } }, [t, hoje, lugar, userId]);

  if (nada || !t || !resumo) return <div className="min-h-[100dvh] bg-black" aria-busy="true" />;
  // whoever began selling right away has not seen this step yet
  if (fixando && fixar) return <Casca><div className="-mt-14">{fixar(onSair)}</div></Casca>;
  if (t === "dia1") {
    return <Dia1Feito resumo={resumo} contexto={{ diaria, lugarAntes: lugarGuardado(userId), abriu: testados(userId), temPlano: !ALVO_IOS && vende }} hora={estado?.combinado?.hora ?? plano.data?.horaInicio ?? null}
      onPronto={async () => { await avisos.pedirSemPrender(); if (fixar) setFixando(true); else onSair(); }} />;
  }
  if (t === "ultimo") return <UltimoDia resumo={resumo} metaMensal={plano.data?.metaMensal ?? 0} onPlano={() => navigate("/planos")} onDepois={onSair} />;
  if (t === "oferta" && oferta) return <OfertaPrincipal resumo={resumo} onDepois={onSair} />;
  return <MelhorHora resumo={resumo} onContinuar={() => { if (t === "oferta" && vende) setOferta(true); else onSair(); }} />;
}
