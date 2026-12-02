/* Access request, VANT Focus 2.0 (Rick, 01/12, after the Opal): full screen, in steps, cancel at any time.
   1) which access: the app the seller tried to open, ONE app picked natively (iPhone), or all of them;
   2) reflection: the gold ring runs the progressive wait (5 s, 1 min, 5 min per DEFCON journey);
   3) how long (5-30 min); 4) frees only that scope and re-blocks by itself. Emergency exit always there.
   The wait starts when the request opens and survives closing it (kept per journey). */
import { useEffect, useState } from "react";
import { ChevronRight, Layers, MousePointerClick, Smartphone } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { COR, haptic } from "@/components/financas/planejar/ui";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";
import { DURACOES_MIN, esperaDoPedido } from "../lib/regras";
import { abrirPedido, gravarSessao, lerSessao, type SessaoFoco } from "../lib/sessao";
import { FocoAnel } from "./foco-anel";
import { FocoEmblema } from "./foco-emblema";
import { BotaoOuro, FocoTela, OURO } from "./foco-tela";

type Etapa = "escopo" | "reflexao" | "duracao" | "emergencia";
const relogio = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const textoEspera = (s: number) => (s < 60 ? `${s} segundos` : s === 60 ? "1 minuto" : `${s / 60} minutos`);

function Opcao({ Icone, titulo, sub, onClick, ocupado }: { Icone: typeof Layers; titulo: string; sub: string; onClick: () => void; ocupado?: boolean }) {
  return (
    <button type="button" disabled={ocupado} onClick={() => { haptic(); onClick(); }}
      className="w-full flex items-center gap-3.5 p-4 rounded-2xl bg-white/[.04] border border-white/[.07] text-left active:scale-[.99] transition-transform disabled:opacity-50">
      <span className="w-10 h-10 rounded-xl grid place-items-center shrink-0" style={{ background: "rgba(245,184,0,.12)" }}><Icone className="w-5 h-5" style={{ color: OURO }} /></span>
      <span className="flex-1 min-w-0"><span className="block text-[15.5px] font-bold">{titulo}</span><span className="block text-[12.5px] text-white/50">{sub}</span></span>
      <ChevronRight className="w-4 h-4 text-white/40" />
    </button>
  );
}

export function FocoLiberar({ aberta, onFechar, sessao }: { aberta: boolean; onFechar: () => void; sessao: string | null }) {
  const acao = useAcaoFoco();
  const est = useEstadoFoco().data;
  const umApp = est?.pedidoUmApp === true;
  const nativo = Capacitor.getPlatform() === "ios" && !est?.demo;
  const [s, setS] = useState<SessaoFoco>(() => lerSessao(sessao));
  const [agora, setAgora] = useState(Date.now());
  const [etapa, setEtapa] = useState<Etapa>("escopo");
  const [soApp, setSoApp] = useState(false);
  const [minutos, setMinutos] = useState<number>(10);

  useEffect(() => {
    if (!aberta) return;
    const novo = abrirPedido(lerSessao(sessao));
    gravarSessao(sessao, novo); setS(novo); setEtapa("escopo"); setAgora(Date.now());
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, [aberta, sessao]);

  const total = esperaDoPedido(s.pedidos);
  const falta = Math.max(0, Math.ceil(((s.esperaAte ?? 0) - agora) / 1000));
  const pronto = s.esperaAte !== null && falta === 0;
  const escolher = (um: boolean) => { setSoApp(um); setEtapa("reflexao"); };

  const liberar = () => acao.mutate({ tipo: "liberar", minutos, soApp }, {
    onSuccess: (e) => { if (!e.liberadoAte) return; const n = { ...s, esperaAte: null }; gravarSessao(sessao, n); setS(n); onFechar(); },
  });
  const sair = () => acao.mutate({ tipo: "encerrar", motivo: "emergencia" }, {
    onSuccess: () => { const n = { ...s, esperaAte: null, emergencia: true }; gravarSessao(sessao, n); setS(n); onFechar(); },
  });

  return (
    <FocoTela aberta={aberta} onFechar={onFechar} rotulo="Pedir acesso">
      {etapa === "escopo" && (
        <div className="flex-1 flex flex-col gap-3 pt-6">
          <h1 className="text-[28px] font-black leading-tight">Qual acesso<br />você precisa?</h1>
          <p className="text-[14px] text-white/55 mb-3">Pedido {s.pedidos} deste DEFCON · o próximo espera {textoEspera(esperaDoPedido(s.pedidos + 1))}.</p>
          {umApp && <Opcao Icone={MousePointerClick} titulo="O app que você tentou abrir" sub="Libera só ele" onClick={() => escolher(true)} />}
          {nativo && <Opcao Icone={Smartphone} titulo="Escolher um app" sub="Libera só o app escolhido" ocupado={acao.isPending}
            onClick={() => acao.mutate({ tipo: "escolherUm" }, { onSuccess: (e) => { if ((e as { escolhido?: boolean }).escolhido) escolher(true); } })} />}
          <Opcao Icone={Layers} titulo="Todos os apps bloqueados" sub="Libera todos por um tempo" onClick={() => escolher(false)} />
          <div className="flex-1" />
          <button type="button" onClick={() => setEtapa("emergencia")} className="h-11 text-[13.5px] font-semibold text-white/45 underline underline-offset-2">Saída de emergência</button>
        </div>
      )}
      {etapa === "reflexao" && (
        <div className="flex-1 flex flex-col items-center justify-center gap-6 text-center">
          <FocoEmblema tamanho={64} />
          <FocoAnel pct={total ? 1 - falta / total : 1} centro={pronto ? "✓" : relogio(falta)} />
          <div>
            <h1 className="text-[26px] font-black leading-tight">Isso ajuda você a<br />alcançar sua meta?</h1>
            <p className="mt-2 text-[14px] text-white/55">Use a espera para decidir se precisa mesmo.</p>
          </div>
          <div className="w-full flex flex-col gap-2 mt-auto">
            <BotaoOuro disabled={!pronto} onClick={() => setEtapa("duracao")}>{pronto ? "Continuar" : `Aguarde ${relogio(falta)}`}</BotaoOuro>
            <button type="button" onClick={onFechar} className="h-12 text-[15px] font-bold text-white/70">Voltar a vender</button>
          </div>
        </div>
      )}
      {etapa === "duracao" && (
        <div className="flex-1 flex flex-col gap-6 pt-6">
          <h1 className="text-[28px] font-black leading-tight">Por quanto tempo?</h1>
          <div className="grid grid-cols-2 gap-3" role="group" aria-label="Tempo de acesso">
            {DURACOES_MIN.map((m) => (
              <button key={m} type="button" onClick={() => { haptic(); setMinutos(m); }} aria-pressed={minutos === m}
                className="h-20 rounded-2xl text-[22px] font-black border transition-colors"
                style={minutos === m ? { borderColor: OURO, background: "rgba(245,184,0,.12)", color: OURO } : { borderColor: "rgba(255,255,255,.08)", background: "rgba(255,255,255,.03)" }}>
                {m} min
              </button>
            ))}
          </div>
          <p className="text-[13px] text-white/50">{soApp ? "Libera só o app escolhido." : "Libera todos os apps bloqueados."} O bloqueio volta sozinho quando o tempo acabar.</p>
          <div className="mt-auto"><BotaoOuro disabled={acao.isPending} onClick={liberar}>Liberar por {minutos} min</BotaoOuro></div>
        </div>
      )}
      {etapa === "emergencia" && (
        <div className="flex-1 flex flex-col gap-4 pt-6">
          <h1 className="text-[28px] font-black leading-tight">Saída de emergência</h1>
          <p className="text-[15px] text-white/65">Desliga o bloqueio até você encerrar este DEFCON. O próximo DEFCON bloqueia de novo.</p>
          <div className="mt-auto flex flex-col gap-2">
            <button type="button" disabled={acao.isPending} onClick={() => { haptic(); sair(); }}
              className="h-14 rounded-2xl text-[16px] font-black disabled:opacity-60" style={{ background: COR.coral, color: "#1A0A0C" }}>Desligar o bloqueio</button>
            <button type="button" onClick={() => setEtapa("escopo")} className="h-12 text-[15px] font-semibold text-white/60">Voltar</button>
          </div>
        </div>
      )}
    </FocoTela>
  );
}
