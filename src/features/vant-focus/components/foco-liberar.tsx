/* Access request (Rick's spec): a wait that grows with each request of the DEFCON (5 s, 1 min, 5 min),
   then 5-30 min of access with the re-block automatic, and the emergency exit. The wait starts when
   the sheet opens and survives closing it (kept per session). */
import { useEffect, useState } from "react";
import { Folha } from "@/shared/components/vant-ui";
import { Barra, Cartao, Chip, COR, haptic } from "@/components/financas/planejar/ui";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";
import { DURACOES_MIN, esperaDoPedido } from "../lib/regras";
import { AvisoDemo } from "./aviso-demo";
import { abrirPedido, gravarSessao, lerSessao, type SessaoFoco } from "../lib/sessao";

const relogio = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const textoEspera = (s: number) => (s < 60 ? `${s} segundos` : s === 60 ? "1 minuto" : `${s / 60} minutos`);

export function FocoLiberar({ aberta, onFechar, sessao }: { aberta: boolean; onFechar: () => void; sessao: string | null }) {
  const acao = useAcaoFoco();
  const est = useEstadoFoco().data;
  const umApp = est?.pedidoUmApp === true;
  const [s, setS] = useState<SessaoFoco>(() => lerSessao(sessao));
  const [agora, setAgora] = useState(Date.now());
  const [minutos, setMinutos] = useState<number>(10);
  const [emergencia, setEmergencia] = useState(false);

  useEffect(() => {
    if (!aberta) return;
    const novo = abrirPedido(lerSessao(sessao));
    gravarSessao(sessao, novo); setS(novo); setEmergencia(false); setAgora(Date.now());
    const t = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(t);
  }, [aberta, sessao]);

  const total = esperaDoPedido(s.pedidos);
  const falta = Math.max(0, Math.ceil(((s.esperaAte ?? 0) - agora) / 1000));
  const pronto = s.esperaAte !== null && falta === 0;
  const proxima = esperaDoPedido(s.pedidos + 1);

  const liberar = () => acao.mutate({ tipo: "liberar", minutos }, {
    onSuccess: (e) => { if (!e.liberadoAte) return; const n = { ...s, esperaAte: null }; gravarSessao(sessao, n); setS(n); onFechar(); },
  });
  const sair = () => acao.mutate({ tipo: "encerrar", motivo: "emergencia" }, {
    onSuccess: () => { const n = { ...s, esperaAte: null, emergencia: true }; gravarSessao(sessao, n); setS(n); onFechar(); },
  });

  return (
    <Folha aberta={aberta} onFechar={onFechar} titulo={emergencia ? "Saída de emergência" : "Liberar apps"}
      sub={emergencia ? "Desliga o bloqueio até o fim deste DEFCON." : `Pedido ${s.pedidos} deste DEFCON · o próximo espera ${textoEspera(proxima)}`}>
      {est?.demo && <AvisoDemo curto />}
      {emergencia ? (
        <>
          <Cartao><p className="text-[14px]" style={{ color: COR.sub }}>Seus apps ficam liberados até você encerrar o DEFCON. O próximo DEFCON bloqueia de novo.</p></Cartao>
          <button type="button" disabled={acao.isPending} onClick={() => { haptic(); sair(); }}
            className="h-12 rounded-[14px] text-[15px] font-black disabled:opacity-60" style={{ background: COR.coral, color: "#1A0A0C" }}>Desligar o bloqueio</button>
          <button type="button" onClick={() => setEmergencia(false)} className="h-10 text-[14px] font-semibold" style={{ color: COR.mute }}>Voltar</button>
        </>
      ) : (
        <>
          <Cartao>
            <p className="text-[11px] font-black tracking-[.14em] uppercase" style={{ color: COR.mute }}>{pronto ? "Pode liberar" : "Seu acesso libera em"}</p>
            <p className="mt-1.5 text-[30px] font-black tabular-nums leading-none" style={{ color: pronto ? COR.verde : COR.texto }} aria-live="polite">{relogio(falta)}</p>
            <div className="mt-3"><Barra pct={total ? 100 * (1 - falta / total) : 100} cor={pronto ? COR.verde : COR.ouro} /></div>
            <p className="text-[12.5px] mt-2" style={{ color: COR.mute }}>Use a espera para decidir se precisa mesmo.</p>
          </Cartao>
          <div className="flex gap-2" role="group" aria-label="Tempo de acesso">
            {DURACOES_MIN.map((m) => <Chip key={m} ativo={minutos === m} onClick={() => setMinutos(m)}>{m} min</Chip>)}
          </div>
          <button type="button" disabled={!pronto || acao.isPending} onClick={() => { haptic("sucesso"); liberar(); }}
            className="h-12 rounded-[14px] text-[15px] font-black disabled:opacity-40" style={{ background: COR.ouro, color: "#141005" }}>
            {pronto ? `Liberar por ${minutos} min` : `Aguarde ${relogio(falta)}`}
          </button>
          <p className="text-[12.5px] text-center -mt-2" style={{ color: COR.mute }}>
            {umApp ? "Libera só o app que você tentou abrir." : "Libera os apps escolhidos. Para liberar só um, toque em “Pedir acesso” na tela de bloqueio dele."} O bloqueio volta sozinho quando o tempo acabar.
          </p>
          <button type="button" onClick={() => setEmergencia(true)} className="h-10 text-[13.5px] font-semibold underline-offset-2 underline" style={{ color: COR.mute }}>
            Saída de emergência
          </button>
        </>
      )}
    </Folha>
  );
}
