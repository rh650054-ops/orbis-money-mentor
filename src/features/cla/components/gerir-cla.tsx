/* Leave the clan; the captain also changes the crest and removes someone. Every exit asks once more. */
import { TEM_COMPETICOES } from "@/app/so-web";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Botao, Folha } from "@/shared/components/vant-ui";
import { useRemoverDoCla, useSairDoCla } from "../api/use-cla-mutations";
import type { Painel } from "../types";
import { MolduraCard } from "./moldura-card";
import { SUAVE } from "./pecas";

/** `arena` = a door to the X1 (web only), which left the clan page. */
export function GerirCla({ painel, aberta, onFechar, arena }: { painel: Painel; aberta: boolean; onFechar: () => void; arena?: boolean }) {
  const navigate = useNavigate();
  const sair = useSairDoCla(), remover = useRemoverDoCla();
  const [confirma, setConfirma] = useState<string | null>(null);
  const eu = painel.membros.find((m) => m.eu), so = painel.membros.length === 1;
  const consequencia = so ? "Você é a única pessoa: o clã acaba." : eu?.capitao ? "Quem está há mais tempo vira capitão. " : "";
  const fechar = () => { setConfirma(null); onFechar(); };
  return (
    <Folha aberta={aberta} onFechar={fechar} titulo={painel.cla.nome} sub="Suas vendas até ontem continuam somando pro clã, mesmo se você sair.">
      <MolduraCard brasao={painel.cla.brasao} nivel={painel.cla.nivel} semanas={painel.cla.semanas} />
      {arena && <Botao className="w-full h-11" onClick={() => navigate(TEM_COMPETICOES ? "/competitions" : "/x1")}>{TEM_COMPETICOES ? "Arena X1 e Competições" : "Arena X1"}</Botao>}
      {painel.cla.sou_capitao && (
        <>
          <Botao tipo="ouro" className="w-full h-11" onClick={() => navigate("/cla/editar")}>Mudar nome e brasão</Botao>
          <ul className="flex flex-col gap-1">
            {painel.membros.filter((m) => !m.eu).map((m) => (
              <li key={m.user_id} className="flex items-center gap-2 min-h-11">
                <span className="flex-1 min-w-0 truncate text-[15px] font-bold">{m.nome}</span>
                {confirma === m.user_id
                  ? <><Botao onClick={() => setConfirma(null)}>Manter</Botao><Botao tipo="perigo" disabled={remover.isPending} onClick={() => remover.mutate(m.user_id, { onSuccess: () => setConfirma(null) })}>Tirar {m.nome}</Botao></>
                  : <Botao tipo="texto" rotulo={`Tirar ${m.nome} do clã`} onClick={() => setConfirma(m.user_id)}>Tirar</Botao>}
              </li>
            ))}
          </ul>
        </>
      )}
      {confirma === "sair" ? (
        <div className="flex flex-col gap-2">
          <p className="text-[14px]" style={{ color: SUAVE }}>{consequencia} Quer mesmo sair?</p>
          <Botao className="w-full h-11" onClick={() => setConfirma(null)}>Ficar no clã</Botao>
          <Botao tipo="perigo" className="w-full h-11" disabled={sair.isPending} onClick={() => sair.mutate(undefined, { onSuccess: fechar })}>Sair do clã</Botao>
        </div>
      ) : <Botao tipo="perigo" className="w-full h-11" onClick={() => setConfirma("sair")}>Sair do clã</Botao>}
    </Folha>
  );
}
