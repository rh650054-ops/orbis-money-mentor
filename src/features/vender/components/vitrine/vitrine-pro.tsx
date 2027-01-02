/* Vender tab for whoever is not Pro yet. Rick, 02/01/2027: it opens on the seller's own sale and the
   question only the bank answers, then an example, how to connect and the gains; the plans moved up, and what
   explains the Pro stays below them. (Before: logo, "Pare de anotar", an animated card, plans at the end.)
   - trial / not subscribed: the plans (Essencial, Pro Anual, Pro Mensal);
   - Essencial subscriber: upgrade only.
   Store build (Play Store / App Store): no prices and no checkout. "link" opens the site, "apple" opens
   Apple's plans screen, "fora" shows nothing to buy. */
import type { ReactNode } from "react";
import { COR } from "@/shared/components/vant-ui";
import { EVENTO_ASSINATURA_LOJA, assinaPelaApple, assinaPeloSite, podeMostrarAssinatura } from "@/shared/lib/cobranca-loja";
import { abrirAssinarNoSite } from "@/shared/lib/assinar-no-site";
import type { DiaConc } from "../../types";
import { HeroiSemBanco, SenhaSegura, type Chamada } from "../heroi-sem-banco";
import { ComoLigar, ExemploComBanco, OQueGanha } from "../por-que-ligar";
import { useApareceu } from "./use-vitrine-motion";
import { VitrineAntesDepois, VitrineRecursos } from "./vitrine-recursos";
import { VitrineContas } from "./vitrine-contas";
import { VitrineRanking } from "./vitrine-ranking";
import { VitrinePlanos } from "./vitrine-planos";
import "./vitrine.css";

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [ref, visto] = useApareceu<HTMLElement>();
  return (
    <section ref={ref} className={`vv-entra ${visto ? "vv-in" : ""}`}>
      <h2 className="text-[18px] font-black tracking-[-.015em] mb-2.5 mt-1">{titulo}</h2>
      {children}
    </section>
  );
}

const PLANOS = "vender-planos";

/** What the gold button does in each build; null where nothing can be bought. */
function chamadaDaVitrine(): Chamada | null {
  const texto = "Quero ligar meu banco";
  if (podeMostrarAssinatura()) {
    return { texto, nota: "Toque pra ver os planos com banco.", onClick: () => document.getElementById(PLANOS)?.scrollIntoView({ behavior: "smooth", block: "start" }) };
  }
  const nota = "O banco vem no VANT Pro. Toque pra ver os planos.";
  if (assinaPelaApple()) return { texto, nota, onClick: () => window.dispatchEvent(new CustomEvent(EVENTO_ASSINATURA_LOJA)) };
  if (assinaPeloSite()) return { texto, nota, onClick: () => void abrirAssinarNoSite() };
  return null;
}

export function VitrinePro({ dia, hoje, assinaEssencial }: {
  /** the latest day with sales (real), or null */
  dia: DiaConc | null;
  hoje: string;
  assinaEssencial: boolean;
}) {
  return (
    <div className="flex flex-col gap-5" style={{ color: COR.texto }}>
      <HeroiSemBanco dia={dia} hoje={hoje} chamada={chamadaDaVitrine()} />
      <SenhaSegura />
      <ExemploComBanco />
      <ComoLigar />
      <OQueGanha />
      {podeMostrarAssinatura() && (
        <div id={PLANOS} className="scroll-mt-3">
          <Bloco titulo={assinaEssencial ? "Suba pro Pro" : "Escolha seu plano"}><VitrinePlanos assinaEssencial={assinaEssencial} /></Bloco>
        </div>
      )}
      <Bloco titulo="O que muda no seu dia"><VitrineAntesDepois /></Bloco>
      <Bloco titulo="Contas em Dia"><VitrineContas /></Bloco>
      <Bloco titulo="Tudo que vem no Pro"><VitrineRecursos /></Bloco>
      <Bloco titulo="Ranking de hoje"><VitrineRanking /></Bloco>
    </div>
  );
}
