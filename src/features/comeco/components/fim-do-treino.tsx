/* After the practice run. "Agora": straight to the real day. Any other answer: the whole closing with
   example numbers (costs -> ranking -> report), then the deal. */
import { useState } from "react";
import { CalendarCheck, Zap } from "lucide-react";
import { CorridaRanking, corridaDeExemplo, prepararSom } from "@/features/corrida-ranking";
import { avisar } from "@/shared/lib/avisar";
import { ehAppDaLoja } from "@/shared/lib/platform";
import { useResponderQuando } from "../api/use-comeco";
import { diaDeVenda, reais } from "../lib/dias";
import { emVendas, quantasVendas } from "../lib/plano-do-comeco";
import { usePlanoSalvo } from "../lib/use-plano-salvo";
import type { EstadoComeco } from "../types";
import { Casca, Fantasma, Medalha, Titulo } from "./casca";
import { CustoDoDia, SeloTreino } from "./custo-do-dia";
import { Caixa, COR, Linha, Rotulo } from "./pecas";
import { SobrouNoBolso } from "./sobrou-no-bolso";

interface Props { userId: string; estado: EstadoComeco; depois: "agora" | "marcado"; preco: number; onVender: () => void; onInicio: () => void }

export function FimDoTreino({ userId, estado, depois, preco, onVender, onInicio }: Props) {
  const plano = usePlanoSalvo(userId);
  const diaria = plano.data?.diaria || 200;
  const [passo, setPasso] = useState<"custo" | "corrida" | "relatorio" | "pronto" | "valer">(depois === "agora" ? "valer" : "custo");
  const [gastou, setGastou] = useState(0);
  const responder = useResponderQuando(userId);
  const vendas = Math.max(2, Math.round(quantasVendas(diaria, preco) * 0.85));
  const vendeu = vendas * preco;
  const c = estado.combinado;

  if (plano.isLoading) return <div className="min-h-[100dvh] bg-black" aria-busy="true" />;
  if (passo === "custo") {
    return <CustoDoDia exemplo iniciais={[Math.round(vendeu * 0.15 / 5) * 5, 10, 0, 0]} onPronto={(l) => { prepararSom(); setGastou(l.reduce((a, x) => a + x.valor, 0)); setPasso("corrida"); }} />;
  }
  if (passo === "corrida") return <CorridaRanking corrida={corridaDeExemplo(vendeu)} porVenda={preco} exemplo onFim={() => setPasso("relatorio")} />;
  if (passo === "relatorio") {
    return (
      <Casca rodape={<button type="button" className="orbis-cta w-full" onClick={() => setPasso("pronto")}>FECHOU, JÁ SEI USAR</button>}>
        <SeloTreino />
        <Titulo linha="No fim do dia," ouro="seu relatório" />
        <div className="mt-6 space-y-3">
          <SobrouNoBolso vendeu={vendeu} gastou={gastou} />
          <Caixa>
            <Linha nome="Vendas" valor={String(vendas)} />
            <Linha nome="Meta do dia" valor={`${Math.round((100 * vendeu) / Math.max(1, diaria))}%`} />
            <Linha nome="Arte pra postar" valor="pronta pra baixar" cor={COR.ouro} />
          </Caixa>
        </div>
      </Casca>
    );
  }
  if (passo === "valer") {
    return (
      <Casca rodape={<button type="button" className="orbis-cta w-full" onClick={onVender}>COMEÇAR A VENDER</button>}>
        <div className="pt-8"><Medalha><Zap size={52} fill="currentColor" strokeWidth={1.5} /></Medalha></div>
        <div className="mt-6"><Rotulo cor={COR.ok}>Treino concluído</Rotulo></div>
        <div className="mt-2"><Titulo linha="Agora é" ouro="pra valer." /></div>
        <p className="mt-3 mb-8 text-[15px]" style={{ color: COR.sub }}>O treino foi apagado. Seu dia começa do zero.</p>
        <Caixa>
          <Linha nome="Meta de hoje" valor={reais(diaria)} cor={COR.ouro} />
          <Linha nome="Dá umas" valor={emVendas(quantasVendas(diaria, preco))} />
        </Caixa>
      </Casca>
    );
  }
  const d = c && estado.hoje ? diaDeVenda(estado.hoje, c.dia) : null;
  const mudou = () => {
    responder.mutate({ tipo: "agora", hora: c?.hora ?? 9 }, { onError: (e) => avisar.silencioso("começo: vender agora", e) });
    onVender();
  };
  return (
    <Casca rodape={<><button type="button" className="orbis-cta w-full" onClick={onInicio}>COMBINADO</button><Fantasma onClick={mudou}>mudei de ideia, vou vender agora</Fantasma></>}>
      <div className="pt-8"><Medalha><CalendarCheck size={46} strokeWidth={2.2} /></Medalha></div>
      <div className="mt-6"><Rotulo cor={COR.ok}>Tudo pronto</Rotulo></div>
      <p className="mt-2 mb-7 text-[32px] font-black leading-[1.1] first-letter:uppercase" style={{ color: COR.ouro }}>{d && c ? `${d.quando === "amanhã" ? "amanhã" : d.semana}, ${c.hora}h` : "quando você quiser"}</p>
      <Caixa>
        <Linha nome="Meta do dia" valor={reais(diaria)} cor={COR.ouro} />
        {c && <Linha nome="Teste grátis" valor="começa nesse dia" cor={COR.ok} />}
        {!ehAppDaLoja() && c && <Linha nome="Aviso no celular" valor={c.tem_aviso ? "ligado" : "desligado"} />}
      </Caixa>
    </Casca>
  );
}
