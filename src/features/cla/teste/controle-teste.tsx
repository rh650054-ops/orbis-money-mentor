/* TEST BUILD ONLY: the control panel. Every button changes only the make-believe world. */
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "@/shared/hooks/use-toast";
import { Botao, Folha, LinhaToggle } from "@/shared/components/vant-ui";
import { diaDaSemana } from "./mundo";
import { alguemEscreve, alguemFalta, automatico, comecarTeste, entrarGente, estaAutomatico, irPara, mundo, rivalVende, sairDoTeste, timeVende, timeVota, useTeste, vender } from "./simulador";

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <section><h3 className="text-[11px] font-black tracking-[.13em] uppercase mb-2" style={{ color: "#8f887c" }}>{titulo}</h3><div className="grid grid-cols-2 gap-2">{children}</div></section>;
}
const G = "w-full h-11 px-2";

export function ControleTeste({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  useTeste();
  const navigate = useNavigate();
  const [recomeca, setRecomeca] = useState(false);
  const m = mundo();
  if (!m) return null;
  const n = m.cla?.membros.length ?? 0, dia = diaDaSemana(m.hoje);
  const diz = (title: string, description?: string) => { toast({ title, description }); };
  const vai = (d: number | undefined, rota: string) => { irPara(d); onFechar(); navigate(rota); window.scrollTo(0, 0); };
  const refaz = (time: boolean) => { comecarTeste(m.cla, time); setRecomeca(false); onFechar(); navigate("/cla"); };
  return (
    <Folha aberta={aberto} onFechar={onFechar} titulo="Controle do teste" sub="Só existe neste celular. Nenhum vendedor vê, e nada entra na sua conta.">
      <div className="flex flex-col gap-5">
        <Grupo titulo={`Meu clã · ${n} de 8`}>
          <Botao className={G} disabled={!m.cla || n >= 8} onClick={() => { const q = entrarGente(); if (q) diz(`${q} entrou no clã`); }}>Entrar 1 pessoa</Botao>
          <Botao className={G} disabled={n < 2} onClick={() => { timeVota(); diz("O time escolheu os dias", dia >= 5 ? "Vale pra semana que vem." : "Vale pra esta semana."); }}>Time escolhe os dias</Botao>
        </Grupo>
        <Grupo titulo="Hoje">
          <Botao tipo="ouro" className={G} disabled={!m.cla} onClick={() => { vender("eu", 40); diz("Você vendeu R$ 40"); }}>Eu vendo R$ 40</Botao>
          <Botao className={G} disabled={n < 2} onClick={() => { const q = timeVende(); if (q) diz(`${q} vendeu`); }}>Alguém do time vende</Botao>
          <Botao className={G} onClick={() => { diz(`O clã ${rivalVende()} vendeu`); }}>Outro clã vende</Botao>
          <Botao className={G} disabled={n < 2} onClick={() => { const q = alguemEscreve(); if (q) diz(`${q} escreveu no chat`); }}>Alguém escreve no chat</Botao>
        </Grupo>
        <Grupo titulo="Passar o tempo">
          <Botao tipo="ouro" className={G} disabled={n < 2 || dia === 6} onClick={() => vai(6, "/cla/guerra")}>{dia === 6 ? "A guerra é hoje" : "Ir pra guerra (sábado)"}</Botao>
          <Botao className={G} disabled={n < 2 || dia === 7} onClick={() => vai(7, "/cla/guerra")}>Ver resultado (domingo)</Botao>
          <Botao className={G} onClick={() => vai(1, "/cla")}>Próxima segunda</Botao>
          <Botao className={G} onClick={() => vai(undefined, "/cla")}>Dia seguinte</Botao>
        </Grupo>
        <LinhaToggle titulo="O time vende sozinho" sub="Ligue e abra o Foco: a lista do clã muda de posição ao vivo." ligado={estaAutomatico()} onChange={automatico} />
        <LinhaToggle titulo="Uma pessoa falta num dia combinado" sub="Quando o dia passa, a última que entrou não sai pra vender." ligado={m.faltoso} onChange={alguemFalta} />
        {recomeca ? (
          <Grupo titulo="Recomeçar como?"><Botao className={G} onClick={() => refaz(true)}>Com time pronto</Botao><Botao className={G} onClick={() => refaz(false)}>Só eu, do zero</Botao></Grupo>
        ) : (
          <div className="grid grid-cols-2 gap-2"><Botao className={G} onClick={() => setRecomeca(true)}>Recomeçar</Botao><Botao tipo="perigo" className={G} onClick={() => { sairDoTeste(); onFechar(); navigate("/cla"); }}>Sair do teste</Botao></div>
        )}
      </div>
    </Folha>
  );
}
