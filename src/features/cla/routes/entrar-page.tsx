/* /cla/entrar/:codigo — the link sent on WhatsApp. */
import { Check } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useClaEstado, useClaPrevia } from "../api/use-cla";
import { useEntrarPeloLink } from "../api/use-cla-mutations";
import { Brasao } from "../components/brasao";
import { avisoPrivacidade } from "../components/convite-card";
import { Carregando, Cartao, Falhou, OURO, Rotulo, SUAVE, Tela } from "../components/pecas";

export default function EntrarClaPage() {
  const { codigo = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const estado = useClaEstado(user?.id), previa = useClaPrevia(user ? codigo : "");
  const entrar = useEntrarPeloLink();
  if (previa.isError) return <Falhou onTentar={() => void previa.refetch()} />;
  if (!user || previa.isLoading || estado.isLoading) return <Carregando />;
  const c = previa.data, meu = estado.data?.cla;
  const trava = !c ? "Esse link não vale mais. Peça um novo pra quem te chamou."
    : meu?.id === c.id ? "Você já está neste clã."
    : meu ? `Você está no clã ${meu.nome}. Pra trocar, saia dele antes.`
    : c.membros >= 8 ? "Esse clã já tem 8 pessoas." : null;
  return (
    <Tela titulo="Convite" voltar="/">
      {c && (
        <div className="relative text-center py-6 overflow-hidden">
          <div className="x1-rays" />
          <Rotulo cor={OURO} className="relative">Você foi chamado</Rotulo>
          <div className="relative grid place-items-center my-4 x1-slam"><Brasao brasao={c.brasao} nivel={c.nivel} tamanho={150} nome={c.nome} /></div>
          <p className="relative text-[26px] font-black leading-tight">{c.nome}</p>
          <p className="relative text-[14px] mt-1" style={{ color: SUAVE }}>{c.membros === 1 ? "1 pessoa" : `${c.membros} pessoas`}{c.capitao ? ` · capitão: ${c.capitao}` : ""}</p>
        </div>
      )}
      <Cartao><p className="text-[14px]">{trava ?? `Vocês combinam os dias da semana e as vendas de todos somam no ranking do mês. ${avisoPrivacidade(c!.membros)}`}</p></Cartao>
      {trava ? <button type="button" className="x1-btn fantasma" onClick={() => navigate(meu ? "/cla" : "/")}>{meu ? "Abrir meu clã" : "Voltar pra Home"}</button>
        : <button type="button" className="x1-btn ouro" disabled={entrar.isPending} onClick={() => entrar.mutate(codigo, { onSuccess: () => navigate("/cla") })}><Check className="w-5 h-5" />ENTRAR NO CLÃ</button>}
    </Tela>
  );
}
