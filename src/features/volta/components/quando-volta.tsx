/* "Quando você volta?" (3rd day) and "Olha o que está te esperando" (7th day, the last call). */
import { CalendarDays, Hand, Zap } from "lucide-react";
import { Caixa, Casca, Fantasma, Linha, Opcao, Rotulo, Titulo, reais } from "@/features/comeco";
import { nomeDoDia, semanaDe, unidades } from "../lib/textos";
import type { Volta } from "../types";

interface Props { v: Volta; diaria: number; recorde: number; salvando: boolean; onHoje: () => void; onOutro: () => void; onParada: () => void; onFechar: () => void }

function Esperando({ v }: { v: Volta }) {
  return (
    <Caixa ouro>
      {v.mercadoria && <Linha nome="Mercadoria parada" valor={`${unidades(v.mercadoria.unidades, v.mercadoria.nome)} · ${reais(v.mercadoria.valor)}`} />}
      {v.melhor_dia && <Linha nome="Seu melhor dia" valor={`${nomeDoDia(v.melhor_dia.dia)}, ${reais(v.melhor_dia.valor)}`} cor="#F5B800" />}
      {v.melhor_hora != null && <Linha nome="Sua melhor hora" valor={`${v.melhor_hora}h`} cor="#F5B800" />}
      <Linha nome="Suas vendas" valor="guardadas" cor="#3DD68C" />
    </Caixa>
  );
}

function Guardado({ v, recorde }: { v: Volta; recorde: number }) {
  return (
    <Caixa>
      <Linha nome="Suas vendas" valor="guardadas" cor="#3DD68C" />
      {recorde > 1 && <Linha nome="Seu recorde" valor={`${recorde} dias seguidos`} />}
      {v.lugar != null && <Linha nome="Seu lugar no ranking" valor={`${v.lugar}º`} />}
    </Caixa>
  );
}

export function QuandoVolta({ v, diaria, recorde, salvando, onHoje, onOutro, onParada, onFechar }: Props) {
  const setimo = v.parado >= 7;
  const opcoes = (
    <div className="mt-5 space-y-3">
      <Opcao icone={Zap} forte titulo={setimo ? "Voltar hoje" : "Hoje"} texto={`com a sua meta de sempre${diaria > 0 ? `, ${reais(diaria)}` : ""}`} onClick={onHoje} disabled={salvando} />
      <Opcao icone={CalendarDays} titulo="Outro dia" texto="você escolhe o dia e a hora" onClick={onOutro} disabled={salvando} />
      <Opcao icone={Hand} titulo="Dei uma parada" texto="eu paro de te chamar até você voltar" onClick={onParada} disabled={salvando} />
    </div>
  );
  return (
    <Casca rodape={<Fantasma onClick={onFechar}>agora não</Fantasma>}>
      <div className="mb-2"><Rotulo cor="#F5B800">{setimo ? (v.parado === 7 ? "7º dia sem vender" : "Faz um tempo que você não vende") : `Sua última venda foi ${semanaDe(v.ultima)}`}</Rotulo></div>
      {setimo ? <Titulo linha="Olha o que está" ouro="te esperando." /> : <Titulo linha="Quando você" ouro="volta?" />}
      {setimo && <div className="mt-5"><Esperando v={v} /></div>}
      {opcoes}
      {setimo ? <p className="mt-5 text-[13.5px]" style={{ color: "#B9B3A6" }}>Depois do 7º dia a VANT não insiste.</p> : <div className="mt-5"><Guardado v={v} recorde={recorde} /></div>}
    </Casca>
  );
}
