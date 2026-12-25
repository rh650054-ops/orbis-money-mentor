/* /cla/novo — create the clan. /cla/editar — the captain changes name and crest (same builder). */
import { useEffect, useState } from "react";
import { Crown, Shield, UserPlus } from "lucide-react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useClaEstado } from "../api/use-cla";
import { useCriarCla, useEditarCla } from "../api/use-cla-mutations";
import { Brasao } from "../components/brasao";
import { EditorBrasao } from "../components/editor-brasao";
import { Carregando, Etiqueta, Falhou, OURO, Rotulo, SUAVE, Tela } from "../components/pecas";
import { BRASAO_INICIAL } from "../lib/brasao";

export default function CriarClaPage({ editar = false }: { editar?: boolean }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const estado = useClaEstado(user?.id);
  const criar = useCriarCla(), mudar = useEditarCla();
  const [nome, setNome] = useState("");
  const [brasao, setBrasao] = useState(BRASAO_INICIAL);
  const [pronto, setPronto] = useState(false);
  const cla = estado.data?.cla;

  useEffect(() => { if (editar && cla) { setNome(cla.nome); setBrasao(cla.brasao); } }, [editar, cla?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (estado.isError) return <Falhou onTentar={() => void estado.refetch()} />;
  if (!user || estado.isLoading) return <Carregando />;
  if (pronto) return (
    <Tela titulo="Clã criado" voltar="/cla">
      <div className="relative text-center py-10 overflow-hidden">
        <div className="x1-rays" />
        <div className="relative grid place-items-center x1-slam"><Brasao brasao={brasao} tamanho={180} nome={nome} /></div>
        <Rotulo cor={OURO} className="mt-5 relative">Nasceu mais um clã</Rotulo>
        <p className="relative text-[32px] font-black leading-tight">{nome.trim()}</p>
        <p className="relative flex justify-center gap-1.5 mt-2.5"><Etiqueta cor={OURO}><Crown className="w-3 h-3" />Capitão: você</Etiqueta><Etiqueta>1 de 8</Etiqueta></p>
        <p className="relative text-[14px] mt-3.5" style={{ color: SUAVE }}>Chame mais um e o clã já vale.</p>
      </div>
      <button type="button" className="x1-btn ouro" onClick={() => navigate("/cla/chamar")}><UserPlus className="w-5 h-5" />CHAMAR MEU TIME</button>
    </Tela>
  );
  if (editar ? !cla?.sou_capitao : cla || !estado.data?.pode_criar) return <Navigate to="/cla" replace />;

  const curto = nome.trim().length < 3;
  const enviando = criar.isPending || mudar.isPending;
  const salvar = () => editar
    ? mudar.mutate({ nome, brasao }, { onSuccess: () => navigate("/cla") })
    : criar.mutate({ nome, brasao }, { onSuccess: () => setPronto(true) });
  return (
    <Tela titulo={editar ? "Nome e brasão" : "Novo clã"} voltar="/cla"
      rodape={<button type="button" className="x1-btn ouro" disabled={curto || enviando} onClick={salvar}><Shield className="w-5 h-5" />{curto ? "ESCOLHA O NOME" : editar ? "SALVAR" : "CRIAR CLÃ"}</button>}>
      <EditorBrasao nome={nome} onNome={setNome} brasao={brasao} onBrasao={setBrasao} nivel={editar ? cla?.nivel : 1} />
    </Tela>
  );
}
