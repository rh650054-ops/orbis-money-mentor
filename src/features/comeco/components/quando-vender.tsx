/* The three ways in: now, tomorrow or another day (Rick, 27/12/2026). */
import { ALVO_IOS } from "@/shared/lib/alvo";
import { Casca, Fantasma, Titulo } from "./casca";
import { Opcao } from "./pecas";

export function QuandoVender({ salvando, onAgora, onAmanha, onOutro }: { salvando: boolean; onAgora: () => void; onAmanha: () => void; onOutro: () => void }) {
  return (
    <Casca>
      <Titulo linha="Quando você" ouro="vai vender?" />
      <div className="mt-8 space-y-3">
        <Opcao titulo="Agora" texto="abre o DEFCON com um treino rápido" onClick={onAgora} disabled={salvando} />
        <Opcao titulo="Amanhã" texto={ALVO_IOS ? "te mostro como funciona e deixo tudo pronto" : "te mostro como funciona e te chamo na hora"} onClick={onAmanha} disabled={salvando} />
        <Opcao titulo="Outro dia" texto="até 7 dias, e o teste grátis espera" onClick={onOutro} disabled={salvando} />
      </div>
    </Casca>
  );
}

export function QuandoPerguntar({ salvando, onPerguntar, onNaoPrecisa, onVoltar }: { salvando: boolean; onPerguntar: (q: "amanha" | "fim_de_semana") => void; onNaoPrecisa: () => void; onVoltar: () => void }) {
  return (
    <Casca rodape={<Fantasma onClick={onVoltar}>voltar e marcar o dia</Fantasma>}>
      <Titulo linha="Sem problema." ouro="Quando eu te pergunto?" />
      <div className="mt-8 space-y-3">
        <Opcao titulo="Amanhã à noite" texto="19h, pra você marcar o dia" onClick={() => onPerguntar("amanha")} disabled={salvando} />
        <Opcao titulo="No fim de semana" texto="sábado, 10h" onClick={() => onPerguntar("fim_de_semana")} disabled={salvando} />
        <Opcao titulo="Não precisa" texto="você volta quando quiser" onClick={onNaoPrecisa} disabled={salvando} />
      </div>
      <p className="mt-5 text-[14px]" style={{ color: "#B9B3A6" }}>Sem dia marcado, os 3 dias grátis contam de hoje.</p>
    </Casca>
  );
}
