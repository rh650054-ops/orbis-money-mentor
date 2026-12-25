/* An offensive clan name: pick the clan, say why. The team decides (rivals cannot take a name down by themselves). */
import { useState } from "react";
import { Folha } from "@/shared/components/vant-ui";
import { toast } from "@/shared/hooks/use-toast";
import { useClaNovas, useDenunciarNome } from "../api/use-cla-chat";
import type { LinhaRanking } from "../types";
import { Brasao } from "./brasao";
import { LinhaFolha, Motivos } from "./motivos";

export function DenunciarNome({ clas }: { clas: LinhaRanking[] }) {
  const [aberta, setAberta] = useState(false), [alvo, setAlvo] = useState<LinhaRanking | null>(null);
  const denunciar = useDenunciarNome();
  const noServidor = typeof useClaNovas(clas.length > 0).data === "number"; // reports came together with the chat
  if (!noServidor || clas.length === 0) return null;
  const fechar = () => { setAberta(false); setAlvo(null); };
  return (
    <>
      <button type="button" onClick={() => setAberta(true)} className="h-11 text-[12.5px] font-semibold underline underline-offset-4" style={{ color: "#8f887c" }}>Denunciar o nome de um clã</button>
      <Folha aberta={aberta} onFechar={fechar} titulo={alvo ? `Por que denunciar "${alvo.nome}"?` : "Qual nome é ofensivo?"} sub="A equipe da VANT analisa e pode trocar o nome.">
        {alvo
          ? <Motivos disabled={denunciar.isPending} onEscolher={(motivo) => denunciar.mutate({ cla: alvo.cla_id, motivo }, { onSuccess: () => { toast({ title: "Denúncia enviada", description: "A equipe da VANT vai analisar." }); fechar(); } })} />
          : <div className="max-h-[50vh] overflow-y-auto">{clas.map((c) => <LinhaFolha key={c.cla_id} onClick={() => setAlvo(c)}><Brasao brasao={c.brasao} nivel={c.nivel} tamanho={34} />{c.nome}</LinhaFolha>)}</div>}
      </Folha>
    </>
  );
}
