/* "Leva a Vant no bolso": pinning the app to the home screen. Used at the end of the start and at the end
   of the first day of whoever began selling right away. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Share, PlusSquare, Check } from "lucide-react";
import { avisar } from "@/shared/lib/avisar";
import { ehAppDaLoja } from "@/shared/lib/platform";

interface EventoInstalar extends Event { prompt: () => Promise<void>; userChoice: Promise<unknown> }

/** The step as a function of what comes next; null when the app is already installed. */
export function useFixarNaTela(): ((aoConcluir: () => void) => ReactNode) | null {
  const jaInstalado = useMemo(
    () =>
      typeof window !== "undefined" &&
      // 28/10: the Play/App Store app is already installed — "fixe na tela inicial" makes no sense there
      (ehAppDaLoja() || window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true),
    [],
  );
  // Android: keeps the browser's own install event
  const promptRef = useRef<EventoInstalar | null>(null);
  const [temPromptNativo, setTemPromptNativo] = useState(false);
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); promptRef.current = e as EventoInstalar; setTemPromptNativo(true); };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  const ehIOS = useMemo(() => /iPhone|iPad|iPod/i.test(navigator.userAgent), []);
  const tela = useCallback((aoConcluir: () => void) => (
    <Fixar
      ehIOS={ehIOS}
      temPromptNativo={temPromptNativo}
      onInstalarNativo={async () => {
        const ev = promptRef.current;
        if (!ev) return;
        try { await ev.prompt(); await ev.userChoice; } catch (e) { avisar.silencioso("fixar: instalar PWA (usuário fechou)", e); }
        promptRef.current = null; setTemPromptNativo(false);
      }}
      onConcluir={aoConcluir}
    />
  ), [ehIOS, temPromptNativo]);
  return jaInstalado ? null : tela;
}

/* ================= FIXAR — "Leva a Vant no bolso" ================= */
function Fixar({ ehIOS, temPromptNativo, onInstalarNativo, onConcluir }: {
  ehIOS: boolean;
  temPromptNativo: boolean;
  onInstalarNativo: () => void;
  onConcluir: () => void;
}) {
  return (
    <div className="w-full pt-[92px] pb-40 flex flex-col items-center">
      {/* mini-celular com o ícone P&B da Vant na tela inicial */}
      <div className="relative overflow-hidden" style={{
        width: 120, height: 150, borderRadius: "22px 22px 0 0",
        border: "3px solid #262626", borderBottom: "none",
        background: "linear-gradient(180deg,#0E0E0E,#141414)",
      }}>
        <div className="absolute left-1/2 -translate-x-1/2" style={{ top: 8, width: 34, height: 5, borderRadius: 99, background: "#262626" }} />
        <div className="absolute left-0 right-0 flex justify-center gap-2.5" style={{ top: 28 }}>
          {[0, 1, 2].map((i) => <div key={i} style={{ width: 20, height: 20, borderRadius: 6, background: "#1E1E1E" }} />)}
        </div>
        <div className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-[5px]" style={{ top: 62 }}>
          <div className="relative" style={{ width: 44, height: 44, borderRadius: 12, background: "#000", border: "1px solid #2A2A2A", boxShadow: "0 0 18px -4px rgba(255,255,255,.35)" }}>
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: 26, height: 26, border: "3px solid #fff" }} />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" style={{ width: 9, height: 9 }} />
          </div>
          <span className="text-[8.5px] font-semibold" style={{ color: "#B9B3A6" }}>Vant</span>
        </div>
      </div>

      <h1 className="font-display text-[23px] font-extrabold leading-[1.35] mt-[22px]">
        Leva a Vant <b style={{ color: "#F5B800" }}>no bolso</b>,<br />igual seus outros apps.
      </h1>
      <p className="text-[13.5px] leading-[1.5] mt-2" style={{ color: "#B9B3A6" }}>
        Fixa na tela inicial: abre com um toque,<br />direto da rua, sem procurar no navegador.
      </p>

      {ehIOS ? (
        /* iOS não tem prompt nativo — ensinamos os 3 toques (dúvida nº 1 da galera) */
        <div className="w-full mt-5 flex flex-col gap-[9px] text-left">
          <Passo n={1} icone={<Share size={20} color="#5AC8FA" strokeWidth={2} />}>
            Toca no botão <b>Compartilhar</b> <span style={{ color: "#B9B3A6", fontWeight: 500 }}>aí embaixo do navegador</span>
          </Passo>
          <Passo n={2} icone={<PlusSquare size={20} color="#F5B800" strokeWidth={2} />}>
            Escolhe <b>“Adicionar à Tela de Início”</b>
          </Passo>
          <Passo n={3} icone={<Check size={20} color="#3DD68C" strokeWidth={2.4} />}>
            Toca em <b>Adicionar</b> — pronto, virou app
          </Passo>
        </div>
      ) : (
        <p className="text-[13px] mt-5" style={{ color: "#B9B3A6" }}>
          {temPromptNativo
            ? "Toca no botão dourado que o resto é com a gente."
            : "Abre o menu do navegador (⋮) e toca em “Adicionar à tela inicial”."}
        </p>
      )}

      <div className="fixed left-8 right-8 bottom-[100px]">
        {!ehIOS && temPromptNativo ? (
          <button type="button" onClick={onInstalarNativo} className="orbis-cta w-full">FIXAR NA TELA INICIAL</button>
        ) : (
          <button type="button" onClick={onConcluir} className="orbis-cta w-full">JÁ FIXEI ✓</button>
        )}
      </div>
      <button type="button" onClick={onConcluir} className="fixed left-0 right-0 bottom-14 text-[13px] font-semibold" style={{ color: "#7E7869" }}>
        fazer isso depois
      </button>
    </div>
  );
}

function Passo({ n, icone, children }: { n: number; icone: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-[14px] px-3.5 py-3 w-full"
      style={{ background: "#101010", border: "1px solid rgba(255,255,255,.09)" }}>
      <span className="orbis-num font-display flex-none w-[26px] h-[26px] rounded-full flex items-center justify-center text-[13px] font-extrabold"
        style={{ background: "rgba(245,184,0,.14)", border: "1px solid rgba(245,184,0,.4)", color: "#F5B800" }}>
        {n}
      </span>
      <span className="flex-none">{icone}</span>
      <p className="text-[13.5px] font-semibold leading-[1.4]">{children}</p>
    </div>
  );
}
