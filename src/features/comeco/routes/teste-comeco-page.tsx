/* TEST ONLY (25/12/2026, Rick: "Pode montar o teste"): day 1 plans, day 2 sells, pulled by a notice.
   Reachable only on preview links. No account, no database: everything stays on the phone. */
import { useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Ato1, Ato2, Ato3, Fixar } from "@/pages/onboarding/OnboardingNovo";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { calcularPlano } from "@/shared/onboarding/plano";
import { Rochas } from "@/shared/onboarding/rochas";
import { Combinado } from "../components/combinado";
import { DiaEHora } from "../components/dia-e-hora";
import { FocoTeste } from "../components/foco-teste";
import { InicioCombinado } from "../components/inicio-combinado";
import { PedirAviso } from "../components/pedir-aviso";
import { AbraPeloIcone, EsperaTeste, FimTeste, IntroTeste } from "../components/telas-do-teste";
import { mandarAviso } from "../lib/aviso";
import { avisoDaHora, avisoDeQuemNaoAbriu, curto, diasPraVender, fimDoTeste } from "../lib/dias";
import { ehLinkDeTeste, guardarEstado, INICIAL, lerEstado, type EstadoTeste, type Passo } from "../lib/estado";
import { useManifestoDeTeste } from "../lib/use-manifesto";

const SEGUNDOS = 20;
const TELAS_DO_TESTE: Passo[] = ["intro", "fixar", "espera", "fim"];

function abriuPeloIcone() {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export default function TesteComecoPage() {
  const [params, setParams] = useSearchParams();
  const doAviso = params.get("passo");
  const [e, setE] = useState<EstadoTeste>(lerEstado);
  const [passo, setPasso] = useState<Passo>("intro");
  const [editandoMeta, setEditandoMeta] = useState(false);
  const [fixou, setFixou] = useState(false);
  const [vendido, setVendido] = useState(0);
  const ehIOS = useMemo(() => /iPhone|iPad|iPod/i.test(navigator.userAgent), []);
  useManifestoDeTeste(params.get("t"));

  const mudar = (parte: Partial<EstadoTeste>) => setE((a) => ({ ...a, ...parte }));
  useEffect(() => { guardarEstado(e); }, [e]);
  // The notice opens the app at the right step, even when it was already open.
  useEffect(() => {
    if (doAviso !== "foco" && doAviso !== "inicio") return;
    setPasso(doAviso);
    setE((a) => ({ ...a, toques: a.toques + 1 }));
    setParams({}, { replace: true });
  }, [doAviso, setParams]);
  // Counts the taps of the person's own path, not of the test screens.
  useEffect(() => {
    if (TELAS_DO_TESTE.includes(passo) || passo === "treino") return;
    const contar = (ev: MouseEvent) => {
      if ((ev.target as HTMLElement | null)?.closest("button,input")) setE((a) => ({ ...a, toques: a.toques + 1 }));
    };
    document.addEventListener("click", contar, true);
    return () => document.removeEventListener("click", contar, true);
  }, [passo]);

  if (!ehLinkDeTeste(window.location.hostname)) return <Navigate to="/" replace />;

  const plano = calcularPlano({ metaMensal: e.metaMensal, diasSemana: e.diasSemana, horasDia: e.horasDia, horaInicio: e.hora });
  const cadastro = getBrazilDate(); // the test pretends the person signed up today
  const dias = diasPraVender(cadastro);
  const dia = dias.find((d) => d.data === e.data) ?? dias[0]!;
  const hora = e.hora ?? 9;
  const quando = `${dia.quando === "amanhã" ? "amanhã" : dia.semana} às ${hora}h`;
  const deNovo = () => { setE(INICIAL); setPasso("ato1"); };
  const negou = () => { setE({ ...INICIAL, hora: 9, aviso: "negado" }); setPasso("inicio"); };
  const ato = (tela: JSX.Element) => (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black text-[#F4F1EA] font-body">
      <Rochas />
      <div key={passo} className="orbis-card-in relative min-h-full flex flex-col items-center px-8 text-center">{tela}</div>
    </div>
  );

  switch (passo) {
    case "intro": return <IntroTeste precisaFixar={ehIOS && !abriuPeloIcone()} onComecar={deNovo} onFixar={() => setPasso("fixar")} onNegou={negou} />;
    case "fixar": return fixou ? <AbraPeloIcone onSemAviso={deNovo} />
      : ato(<Fixar ehIOS={ehIOS} temPromptNativo={false} onInstalarNativo={() => undefined} onConcluir={() => setFixou(true)} />);
    case "ato1": return ato(<Ato1 onAvancar={() => setPasso("ato2")} />);
    case "ato2": return ato(
      <Ato2 metaMensal={e.metaMensal} setMetaMensal={(metaMensal) => mudar({ metaMensal })} editandoMeta={editandoMeta} setEditandoMeta={setEditandoMeta}
        diasSemana={e.diasSemana} setDiasSemana={(diasSemana) => mudar({ diasSemana })} horasDia={e.horasDia} setHorasDia={(horasDia) => mudar({ horasDia })}
        onCalcular={() => setPasso("ato3")} />);
    case "ato3": return ato(<Ato3 plano={plano} onAvancar={() => setPasso("dia")} />);
    case "dia": return <DiaEHora dias={dias} cadastro={cadastro} diaria={plano.diaria} data={e.data} hora={e.hora}
      onMarcar={(data, h) => { mudar({ data, hora: h, agora: false }); setPasso("aviso"); }}
      onAgora={() => { mudar({ agora: true }); setPasso("foco"); }} />;
    case "aviso": return <PedirAviso quando={quando} aviso={avisoDaHora(hora, plano.diaria)}
      onResposta={(aviso) => { mudar(aviso === "liberado" ? { aviso, toques: e.toques + 2 } : { aviso }); setPasso("combinado"); }} />;
    case "combinado": return <Combinado quando={`${dia.semana[0]!.toUpperCase()}${dia.semana.slice(1)} às ${hora}h.`} diaria={plano.diaria} horas={e.horasDia}
      valorHora={plano.hora} testeAte={curto(fimDoTeste(cadastro, dia.data))} temAviso={e.aviso === "liberado"} onPronto={() => setPasso("espera")} onTreino={() => setPasso("treino")} />;
    case "espera": return <EsperaTeste quando={quando} temAviso={e.aviso === "liberado"} segundos={SEGUNDOS}
      mandar={(qual) => mandarAviso(qual === "hora" ? avisoDaHora(hora, plano.diaria) : avisoDeQuemNaoAbriu(hora), SEGUNDOS)}
      onInicio={() => setPasso("inicio")} onFoco={() => setPasso("foco")} />;
    case "inicio": return <InicioCombinado hora={hora} diaria={plano.diaria} onComecar={() => setPasso("foco")} onMudar={() => setPasso("dia")} />;
    case "treino": return <FocoTeste key="treino" treino diaria={plano.diaria} horas={e.horasDia} valorHora={plano.hora} onVendeu={() => undefined} onSair={() => setPasso("combinado")} />;
    case "foco": return <FocoTeste key="foco" diaria={plano.diaria} horas={e.horasDia} valorHora={plano.hora}
      onVendeu={(v) => { setVendido(v); setPasso("fim"); }} onSair={() => setPasso(e.agora ? "dia" : "inicio")} />;
    default: return <FimTeste valor={vendido} toques={e.toques} onDeNovo={deNovo} onNegou={negou} />;
  }
}
