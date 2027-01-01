/* The three ways in: now, tomorrow or another day (Rick, 27/12/2026). */
import { CalendarDays, Moon, Sunrise, TreePalm, X, Zap } from "lucide-react";
import { ehAppDaLoja } from "@/shared/lib/platform";
import { Casca, Fantasma, Titulo } from "./casca";
import { Opcao } from "./pecas";

export function QuandoVender({ salvando, onAgora, onAmanha, onOutro }: { salvando: boolean; onAgora: () => void; onAmanha: () => void; onOutro: () => void }) {
  return (
    <Casca passo={3}>
      <Titulo linha="Quando você" ouro="vai vender?" />
      <div className="mt-7 space-y-3 orbis-stagger">
        <Opcao icone={Zap} forte titulo="Agora" texto="abre o DEFCON com um treino rápido" onClick={onAgora} disabled={salvando} />
        <Opcao icone={Sunrise} titulo="Amanhã" texto={ehAppDaLoja() ? "te mostro como funciona e deixo tudo pronto" : "te mostro como funciona e te chamo na hora"} onClick={onAmanha} disabled={salvando} />
        <Opcao icone={CalendarDays} titulo="Outro dia" texto="até 7 dias, e o teste grátis espera" onClick={onOutro} disabled={salvando} />
      </div>
    </Casca>
  );
}

export function QuandoPerguntar({ salvando, onPerguntar, onNaoPrecisa, onVoltar }: { salvando: boolean; onPerguntar: (q: "amanha" | "fim_de_semana") => void; onNaoPrecisa: () => void; onVoltar: () => void }) {
  return (
    <Casca passo={3} rodape={<Fantasma onClick={onVoltar}>voltar e marcar o dia</Fantasma>}>
      <Titulo linha="Sem problema." ouro="Quando eu te pergunto?" />
      <div className="mt-7 space-y-3 orbis-stagger">
        <Opcao icone={Moon} titulo="Amanhã à noite" texto="19h, pra você marcar o dia" onClick={() => onPerguntar("amanha")} disabled={salvando} />
        <Opcao icone={TreePalm} titulo="No fim de semana" texto="sábado, 10h" onClick={() => onPerguntar("fim_de_semana")} disabled={salvando} />
        <Opcao icone={X} titulo="Não precisa" texto="você volta quando quiser" onClick={onNaoPrecisa} disabled={salvando} />
      </div>
      <p className="mt-5 text-[14px]" style={{ color: "#B9B3A6" }}>Sem dia marcado, os 3 dias grátis contam de hoje.</p>
    </Casca>
  );
}
