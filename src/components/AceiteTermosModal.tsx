import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ChevronRight, FileLock2, ScrollText, ShieldCheck } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { TextoIa, useResponderConsentimentoIa } from "@/features/consentimento-ia";
import { TERMOS_VERSAO } from "@/shared/lib/termos";

// LGPD: aceite único dos Termos de Uso e da Política de Privacidade.
// Aparece UMA vez por usuário (por versão dos documentos) logo após o login;
// grava versão + data em profiles e nunca mais aparece. Se os documentos
// mudarem de forma relevante, basta subir TERMOS_VERSAO (shared/lib/termos.ts) que todos re-aceitam.
//
// 23/11/2026: a mesma tela pede a permissão de IA de terceiros (App Store 5.1.2(i) + LGPD
// art. 8º: cláusula destacada, nunca genérica). Caixa SEPARADA e DESMARCADA: aceitar os
// Termos não liga a IA. Marcada → consentimento_ia.permitido = true; desmarcada → false.


const DOCUMENTOS = [
  { href: "/termos", nome: "Termos de Uso", texto: "As regras da conta e da assinatura", icone: ScrollText },
  { href: "/privacidade", nome: "Política de Privacidade", texto: "Que dados usamos, pra quê, e os seus direitos", icone: FileLock2 },
] as const;

export default function AceiteTermosModal({ userId }: { userId: string }) {
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [ia, setIa] = useState(false);
  const [verIa, setVerIa] = useState(false);
  const responderIa = useResponderConsentimentoIa(userId);
  const qc = useQueryClient();
  const { pathname } = useLocation();
  // Os links abaixo são <a target="_blank">, e NÃO <Link> do react-router, de
  // propósito: consentimento não pode depender do roteamento interno do app.
  // Abrindo em aba nova, o documento carrega direto do servidor — imune a chunk
  // que falhou no cache, a overlay por cima e a qualquer guarda de rota.
  // O modal e' montado no layout, entao aparece em TODA rota. Sem esta linha, ao
  // clicar em "Termos de Uso" o app navegava certinho... e o modal continuava por
  // cima, tampando a pagina inteira. Do lado do vendedor parecia que o clique nao
  // funcionava. Enquanto ele esta' lendo, o modal sai da frente e volta depois.
  const lendoDocumento = pathname === "/termos" || pathname === "/privacidade";

  useEffect(() => {
    let vivo = true;
    supabase
      .from("profiles")
      .select("termos_aceitos_versao")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!vivo) return;
        // 25/11 (Rick: "toda hora aparece o pop-up Seus dados com transparência"): a failed read
        // (expired token, no signal — 401s seen in the logs) came back as "no data" and the screen
        // reopened for someone who had already accepted. Unknown = do not ask now. And a NEWER
        // acceptance than this app's version also counts (an older cached app saved its own).
        if (error || !data) return;
        const versao = (data as { termos_aceitos_versao?: string | null }).termos_aceitos_versao;
        setAberto(!versao || versao < TERMOS_VERSAO);
      });
    return () => { vivo = false; };
  }, [userId]);

  const aceitar = async () => {
    setSalvando(true);
    setErro("");
    const { error } = await supabase
      .from("profiles")
      .update({ termos_aceitos_versao: TERMOS_VERSAO, termos_aceitos_em: new Date().toISOString() } as never)
      .eq("user_id", userId);
    if (!error) {
      try { await responderIa.mutateAsync(ia); }
      catch { setSalvando(false); setErro("Não consegui salvar sua escolha sobre a IA — confere a internet e toca de novo."); return; }
      setSalvando(false);
      void qc.invalidateQueries({ queryKey: ["termos-aceitos"] });
      setAberto(false);
      return;
    }
    setSalvando(false);
    // Antes, falha aqui era SILENCIOSA: o botao voltava ao normal e o vendedor
    // clicava pra sempre achando que o app travou. Agora ele sabe o que houve.
    setErro("Não consegui salvar seu aceite — confere a internet e toca de novo.");
  };

  // iPhone (23/11): the login field stayed focused under this screen, so the keyboard flashed
  // open and shut over it. Drop the focus as soon as the screen shows.
  useEffect(() => {
    if (aberto && !lendoDocumento) (document.activeElement as HTMLElement | null)?.blur?.();
  }, [aberto, lendoDocumento]);

  if (!aberto || lendoDocumento) return null;

  return (
    // pointerEvents "auto" A FORCA: quando o popup de teste expirado (Radix
    // Dialog) esta aberto embaixo, o Radix desliga os cliques do <body> inteiro
    // (pointer-events: none) — e este modal, desenhado POR CIMA, ficava bonito
    // e MORTO: o vendedor via "Li e aceito", clicava, e nada. Preso entre os
    // dois. Reativar os cliques so' nesta camada resolve sem mexer no paywall.
    <div
      className="fixed inset-0 z-[95] bg-background/85 backdrop-blur-sm flex flex-col items-center p-4 overflow-y-auto overscroll-contain"
      style={{ pointerEvents: "auto" }}
    >
      {/* 03/12: the card used to be pinned to the bottom with no scroll, so on a short screen (or
          after "Ver o que é enviado") its top — the Termos links and the AI checkbox — went off-screen.
          mt-auto keeps it at the bottom when it fits and lets the page scroll when it does not. */}
      <div className="w-full max-w-md mt-auto sm:my-auto shrink-0 rounded-[26px] p-5 font-body" style={{ background: "#0A0A0B", color: "#F4F1EA", border: "1px solid rgba(245,184,0,.45)", boxShadow: "0 -10px 60px -20px rgba(245,184,0,.35)" }}>
        <div className="text-center">
          <span aria-hidden className="vant-estoura mx-auto w-14 h-14 rounded-full flex items-center justify-center" style={{ color: "#F5B800", background: "radial-gradient(circle at 35% 25%, #4A3808, #1A1305 70%)", border: "1.5px solid rgba(245,184,0,.75)", boxShadow: "0 0 30px rgba(245,184,0,.35)" }}><ShieldCheck size={26} strokeWidth={2.2} /></span>
          <h2 className="font-display mt-3 text-[24px] font-black leading-[1.15] tracking-[-.03em]">Seus dados, <span style={{ color: "#F5B800" }}>com transparência</span></h2>
          <p className="mt-1.5 text-[13.5px] leading-snug" style={{ color: "#B9B3A6" }}>Leia e confirme uma vez só. Cada texto abre numa aba nova.</p>
        </div>
        <div className="mt-4 rounded-[20px] divide-y divide-white/[.07]" style={{ background: "linear-gradient(170deg,#191919,#0C0C0C)", border: "1px solid rgba(255,255,255,.10)" }}>
          {DOCUMENTOS.map(({ href, nome, texto, icone: Icone }) => (
            <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="orbis-press flex items-center gap-3 px-3.5 py-3">
              <span aria-hidden className="flex-none w-9 h-9 rounded-[11px] flex items-center justify-center" style={{ background: "rgba(245,184,0,.12)", border: "1px solid rgba(245,184,0,.35)", color: "#F5B800" }}><Icone size={18} strokeWidth={2.3} /></span>
              <span className="flex-1 min-w-0">
                <b className="block text-[14.5px] font-extrabold leading-tight">{nome}</b>
                <span className="block text-[12.5px] leading-snug mt-0.5" style={{ color: "#B9B3A6" }}>{texto}</span>
              </span>
              <ChevronRight aria-hidden size={18} style={{ color: "#F5B800" }} />
            </a>
          ))}
        </div>
        <div className="mt-3 rounded-[20px] px-3.5 py-3" style={{ background: ia ? "linear-gradient(170deg,#2A2006,#110E04)" : "linear-gradient(170deg,#191919,#0C0C0C)", border: `1px solid ${ia ? "rgba(245,184,0,.65)" : "rgba(255,255,255,.10)"}` }}>
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={ia} onChange={(e) => setIa(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[#F5B800]" />
            <span className="flex-1">
              <b className="block text-[14.5px] font-extrabold leading-tight">Autorizo usar IA <span className="font-bold" style={{ color: "#8F897C" }}>(opcional)</span></b>
              <span className="block text-[12.5px] leading-snug mt-1" style={{ color: "#B9B3A6" }}>
                <b style={{ color: "#F4F1EA" }}>Anthropic (Claude)</b> e <b style={{ color: "#F4F1EA" }}>OpenAI (ChatGPT)</b> recebem dados como vendas, metas, finanças, contas, banco, mensagens, voz, fotos e extratos pra te dar dicas, relatórios e respostas. Sem marcar, nada é enviado e o resto funciona igual.
              </span>
            </span>
          </label>
          {verIa ? <div className="mt-3"><TextoIa /></div> : (
            <button type="button" onClick={() => setVerIa(true)} className="min-h-[40px] pl-9 inline-flex items-center gap-1 text-[13px] font-extrabold" style={{ color: "#F5B800" }}>Ver tudo o que é enviado <ChevronRight size={15} aria-hidden /></button>
          )}
        </div>
        {erro && <p className="mt-3 text-[13px] font-semibold" style={{ color: "#E5737F" }}>{erro}</p>}
        <button type="button" className="orbis-cta w-full mt-4 disabled:opacity-60" onClick={aceitar} disabled={salvando}>
          {salvando ? "Salvando…" : erro ? "Tentar de novo" : "Li e concordo com os Termos"}
        </button>
      </div>
    </div>
  );
}
