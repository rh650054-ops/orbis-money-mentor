/* /cla/guerra — the Saturday war: the starting line, the live race and the result. */
import { useEffect, useRef } from "react";
import { toast } from "@/shared/hooks/use-toast";
import { useClaGuerra } from "../api/use-cla";
import { Corrida } from "../components/corrida";
import { ListaGuerra, MeuLugar, PodioGuerra, PremioADefinir, TimeNaGuerra } from "../components/guerra-corpo";
import { Carregando, Cartao, Etiqueta, Falhou, SUAVE, Tela } from "../components/pecas";
import { diasPraGuerra, resumoGuerra } from "../lib/guerra";
import { ComandosGuerra } from "../teste/comandos-guerra";
import { hojeDoCla, testeLigado } from "../teste/simulador";

export default function GuerraPage() {
  const guerra = useClaGuerra(), g = guerra.data;
  const { eu } = g ? resumoGuerra(g) : { eu: undefined };
  const lugar = useRef<number | null>(null);
  // the moment my clan passes another one
  useEffect(() => {
    if (g?.fase !== "vivo" || !eu) { lugar.current = null; return; }
    const antes = lugar.current;
    lugar.current = eu.posicao;
    if (antes !== null && eu.posicao < antes && eu.total > 0) toast(eu.posicao === 1 ? { title: "VIRADA! Seu clã está em 1º" } : { title: `Vocês passaram o clã ${g.clas[eu.posicao]?.nome ?? ""}`, description: `Agora em ${eu.posicao}º.` });
  }, [g, eu]);
  if (!testeLigado()) return <Tela titulo="Guerra de sábado" voltar="/cla"><Cartao className="text-center"><p className="text-[15px] font-extrabold">A guerra ainda está em teste</p><p className="text-[13px] mt-1" style={{ color: SUAVE }}>Entre no teste pela tela do clã pra ver a corrida.</p></Cartao></Tela>;
  if (guerra.isError) return <Falhou onTentar={() => void guerra.refetch()} />;
  if (!g) return <Carregando />;
  const hoje = hojeDoCla(), n = diasPraGuerra(g, hoje);
  if (!eu) return <Tela titulo="Guerra de sábado" voltar="/cla"><Cartao className="text-center"><p className="text-[15px] font-extrabold">Seu clã entra na guerra com 2 pessoas</p><p className="text-[13px] mt-1" style={{ color: SUAVE }}>Abra o Controle e toque em Entrar 1 pessoa.</p></Cartao></Tela>;
  const comandos = <ComandosGuerra fase={g.fase} />;
  if (g.fase === "vivo") return (
    <Tela titulo="Guerra ao vivo" voltar="/cla" direita={<Etiqueta cor="#ff7d8c"><i className="cla-vivo" />até 23:59</Etiqueta>} rodape={comandos}>
      <MeuLugar guerra={g} />
      <Corrida clas={g.clas} />
      <TimeNaGuerra guerra={g} />
      <ListaGuerra clas={g.clas} />
      <PremioADefinir />
    </Tela>
  );
  if (g.fase === "fim") return (
    <Tela titulo="Resultado da guerra" voltar="/cla" rodape={comandos}>
      <div className="text-center"><p className="text-[26px] font-black leading-tight">{eu.posicao === 1 ? "Seu clã venceu a guerra!" : `${g.clas[0]?.nome} venceu`}</p><p className="text-[14px] mt-1" style={{ color: SUAVE }}>{eu.posicao === 1 ? "O maior total vendido no sábado foi de vocês." : `Vocês fecharam em ${eu.posicao}º. Sábado que vem tem mais.`}</p></div>
      <PodioGuerra clas={g.clas} />
      <PremioADefinir />
      <ListaGuerra clas={g.clas} />
    </Tela>
  );
  return (
    <Tela titulo="Guerra de sábado" voltar="/cla" direita={<Etiqueta cor="#ff7d8c">{n === 1 ? "é amanhã" : `faltam ${n} dias`}</Etiqueta>} rodape={comandos}>
      <div className="text-center"><p className="text-[24px] font-black leading-tight">{g.clas.length} clãs na largada</p><p className="text-[14px] mt-1" style={{ color: SUAVE }}>Vence o maior total vendido no sábado, da meia-noite às 23:59.</p></div>
      <Corrida clas={g.clas} parado />
      <PremioADefinir />
    </Tela>
  );
}
