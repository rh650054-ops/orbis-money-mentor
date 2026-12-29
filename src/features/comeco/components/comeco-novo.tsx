/* The first minutes of a new account (Rick, 27/12/2026): product and price -> the plan -> when to sell ->
   (day, notice, home screen) -> the practice run. Everything is saved as it goes. */
import { useEffect, useState, type ReactNode } from "react";
import { ALVO_IOS } from "@/shared/lib/alvo";
import { avisar } from "@/shared/lib/avisar";
import { carregarPlano, salvarHoraInicio, salvarPlano, type PlanoCalculado } from "@/shared/onboarding/plano";
import { useCriarPrimeiroProduto } from "../api/use-gravar";
import { useResponderQuando, type OndeParou, type RespostaQuando } from "../api/use-comeco";
import { diaDeVenda, diasPraVender, somarDias } from "../lib/dias";
import { montarPlano } from "../lib/plano-do-comeco";
import { useAvisos } from "../lib/use-avisos";
import type { EstadoComeco } from "../types";
import { Casca } from "./casca";
import { DiaEHora } from "./dia-e-hora";
import { MontaPlano } from "./monta-plano";
import { PedirAviso } from "./pedir-aviso";
import { ProdutoEPreco } from "./produto-e-preco";
import { QuandoPerguntar, QuandoVender } from "./quando-vender";

type Passo = "produto" | "plano" | "quando" | "dia" | "perguntar" | "aviso" | "fixar";
const NUMERO: Record<Passo, number> = { produto: 1, plano: 2, quando: 3, dia: 3, perguntar: 3, aviso: 4, fixar: 5 };

interface Props {
  userId: string;
  estado: EstadoComeco;
  /** closed in the middle: the step and what was saved; null = from the first screen */
  parou?: OndeParou | null;
  /** the "fixe na tela inicial" step; null when the app is already installed */
  fixar: ((aoConcluir: () => void) => ReactNode) | null;
  /** how far each account got (profiles.onboarding_step) */
  onPasso: (n: number) => void;
  onTreino: (depois: "agora" | "marcado") => void;
}

export function ComecoNovo({ userId, estado, parou, fixar, onPasso, onTreino }: Props) {
  // closed the app after answering "quando": goes on from there, nothing is asked twice
  const [passo, setPasso] = useState<Passo>(estado.combinado ? "aviso" : parou?.passo ?? "produto");
  const [preco, setPreco] = useState(parou?.preco ?? 10);
  const [plano, setPlano] = useState<PlanoCalculado>(() => parou?.plano ?? montarPlano(4800, 6, estado.combinado?.hora ?? 9));
  const produto = useCriarPrimeiroProduto(userId);
  const responder = useResponderQuando(userId);
  const avisos = useAvisos(userId, estado, plano.diaria);
  const hoje = estado.hoje ?? "";
  const cadastro = estado.cadastro ?? hoje;
  const hora = plano.horaInicio ?? 9;
  const jaRespondeu = !!estado.combinado;

  const ir = (p: Passo) => { setPasso(p); onPasso(NUMERO[p]); };
  const depoisDoAviso = () => (fixar ? ir("fixar") : onTreino("marcado"));
  const semAviso = passo === "aviso" && !avisos.pode;
  useEffect(() => { if (jaRespondeu) void carregarPlano(userId).then((p) => { if (p && p.metaMensal > 0) setPlano(p); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (semAviso) depoisDoAviso(); }, [semAviso]); // eslint-disable-line react-hooks/exhaustive-deps

  const mandar = (r: RespostaQuando, aoDarCerto: () => void) => responder.mutate(r, {
    onSuccess: () => { if (r.hora !== hora) { setPlano({ ...plano, horaInicio: r.hora }); void salvarHoraInicio(userId, r.hora); } aoDarCerto(); },
    onError: (e) => avisar.usuario("Não consegui marcar. Tenta de novo.", e, "começo: quando vai vender"),
  });
  const agora = () => {
    // selling now never waits for the network: the hour is only for the next days' notices
    responder.mutate({ tipo: "agora", hora }, { onError: (e) => avisar.silencioso("começo: vender agora", e) });
    onTreino("agora");
  };

  switch (passo) {
    case "produto":
      return <ProdutoEPreco onPronto={(p) => {
        setPreco(p.preco);
        produto.mutate(p, { onError: (e) => avisar.silencioso("começo: primeiro produto", e) });
        ir("plano");
      }} />;
    case "plano":
      return <MontaPlano preco={preco} onSalvar={(p) => { setPlano(p); void salvarPlano(userId, p); if (ALVO_IOS && !estado.pode_marcar) onTreino("agora"); else ir("quando"); }} />;
    case "quando":
      return <QuandoVender salvando={responder.isPending} onAgora={agora} onOutro={() => ir("dia")}
        onAmanha={() => mandar({ tipo: "dia", dia: somarDias(hoje, 1), hora }, () => ir("aviso"))} />;
    case "dia":
      return <DiaEHora dias={diasPraVender(hoje, cadastro)} cadastro={cadastro} diaria={plano.diaria} data={null} hora={hora} salvando={responder.isPending}
        onAgora={agora} onDepois={() => (ALVO_IOS ? depoisDoAviso() : ir("perguntar"))} textoDepois="ainda não sei"
        onMarcar={(dia, h) => mandar({ tipo: "dia", dia, hora: h }, () => ir("aviso"))} />;
    case "perguntar":
      if (ALVO_IOS) return null; // asking later is a browser notice
      return <QuandoPerguntar salvando={responder.isPending} onVoltar={() => ir("dia")} onNaoPrecisa={depoisDoAviso}
        onPerguntar={(quando) => mandar({ tipo: "perguntar", quando, hora }, () => ir("aviso"))} />;
    case "aviso": {
      if (semAviso) return null;
      const d = estado.combinado ? diaDeVenda(hoje, estado.combinado.dia) : null;
      const quando = d ? `${d.quando === "amanhã" ? "amanhã" : d.semana} às ${estado.combinado?.hora}h` : "pra marcar o dia";
      const lista = avisos.textos().lista;
      return <PedirAviso quando={quando} aviso={lista.find((t) => t.titulo.startsWith("Hoje")) ?? lista[0]!} pedir={avisos.pedir} onResposta={depoisDoAviso} />;
    }
    case "fixar":
      return <Casca><div className="-mt-14">{fixar?.(() => onTreino("marcado"))}</div></Casca>;
  }
}
