/* Screens that belong to the TEST, not to the app: start, waiting for the notice, result. */
import { useState } from "react";
import { reais } from "../lib/dias";
import { Casca, Fantasma, Titulo } from "./casca";

const SELO = "text-[10.5px] font-extrabold uppercase tracking-[.18em] mb-3";
const texto = "mt-5 text-[15px] leading-relaxed";
const Selo = () => <p className={SELO} style={{ color: "#3DD68C" }}>Tela só do teste</p>;

export function IntroTeste({ precisaFixar, onComecar, onFixar, onNegou }: { precisaFixar: boolean; onComecar: () => void; onFixar: () => void; onNegou: () => void }) {
  return (
    <Casca rodape={
      <>
        <button type="button" className="orbis-cta w-full" onClick={precisaFixar ? onFixar : onComecar}>{precisaFixar ? "FIXAR NA TELA PRIMEIRO" : "COMEÇAR O TESTE"}</button>
        {precisaFixar && <Fantasma claro onClick={onComecar}>ver sem o aviso</Fantasma>}
        <Fantasma onClick={onNegou}>pular pra quem disse não pro aviso</Fantasma>
      </>
    }>
      <Selo />
      <Titulo linha="Faz de conta que você" ouro="acabou de se cadastrar" />
      <p className={texto} style={{ color: "#B9B3A6" }}>Aqui nenhuma conta é criada, nada é salvo no banco e nenhum vendedor vê. O cadastro ficou de fora, porque criaria uma conta de verdade.</p>
      {precisaFixar && <p className={texto} style={{ color: "#F4F1EA" }}>No iPhone, o aviso só chega se a VANT estiver fixada na tela. Fixa, abre pelo ícone e começa por lá.</p>}
    </Casca>
  );
}

export function AbraPeloIcone({ onSemAviso }: { onSemAviso: () => void }) {
  return (
    <Casca rodape={<Fantasma claro onClick={onSemAviso}>seguir aqui, sem o aviso</Fantasma>}>
      <Selo />
      <Titulo linha="Agora sai daqui e abre" ouro="o ícone “VANT teste”" />
      <img src="/vant-icon-192.png" alt="Ícone da VANT" className="mx-auto mt-10 rounded-[24px]" style={{ width: 104, height: 104 }} />
      <p className={texto} style={{ color: "#B9B3A6" }}>Ele está na tela inicial do seu celular. O teste começa por lá.</p>
    </Casca>
  );
}

interface EsperaProps { quando: string; temAviso: boolean; segundos: number; mandar: (qual: "hora" | "naoAbriu") => Promise<boolean>; onInicio: () => void; onFoco: () => void }
export function EsperaTeste({ quando, temAviso, segundos, mandar, onInicio, onFoco }: EsperaProps) {
  const [estado, setEstado] = useState<"parado" | "indo" | "falhou">("parado");
  const enviar = async (qual: "hora" | "naoAbriu") => setEstado((await mandar(qual)) ? "indo" : "falhou");
  return (
    <Casca rodape={temAviso ? (
      <>
        <button type="button" className="orbis-cta w-full" onClick={() => void enviar("hora")}>{estado === "indo" ? "MANDAR DE NOVO" : "SIMULAR O DIA 2"}</button>
        <Fantasma claro onClick={() => void enviar("naoAbriu")}>mandar o aviso de quem não abriu</Fantasma>
        <Fantasma onClick={onFoco}>o aviso não chegou, ir pro dia 2</Fantasma>
      </>
    ) : <button type="button" className="orbis-cta w-full" onClick={onInicio}>SIMULAR O DIA 2</button>}>
      <Selo />
      {estado === "indo" ? (
        <>
          <Titulo linha="Bloqueia o celular agora." ouro={`O aviso chega em ${segundos} segundos`} />
          <p className={texto} style={{ color: "#B9B3A6" }}>Quando chegar, toca nele.</p>
        </>
      ) : (
        <>
          <Titulo linha="Fim do dia 1." ouro="A pessoa fecha a VANT" />
          <p className={texto} style={{ color: "#B9B3A6" }}>
            {temAviso ? <>No app de verdade, o aviso chega {quando}. Aqui ele chega em {segundos} segundos, com o celular bloqueado.</>
              : <>Sem o aviso, ninguém chama. No dia marcado, quando a pessoa abrir a VANT, o combinado aparece primeiro.</>}
          </p>
        </>
      )}
      {estado === "falhou" && <p role="alert" className={texto} style={{ color: "#FF8A8A" }}>Não consegui mandar o aviso neste celular. Pode ir direto pro dia 2.</p>}
    </Casca>
  );
}

export function FimTeste({ valor, toques, onDeNovo, onNegou }: { valor: number; toques: number; onDeNovo: () => void; onNegou: () => void }) {
  return (
    <Casca rodape={
      <>
        <button type="button" className="orbis-cta w-full" onClick={onDeNovo}>TESTAR DE NOVO</button>
        <Fantasma claro onClick={onNegou}>ver quem disse não pro aviso</Fantasma>
      </>
    }>
      <Selo />
      <Titulo linha="Primeira venda feita:" ouro={reais(valor)} />
      <p className="orbis-num mt-10 text-[72px] font-extrabold leading-none">{toques}</p>
      <p className="mt-2 text-[15px]" style={{ color: "#B9B3A6" }}>toques seus, sem contar o cadastro</p>
      <p className={texto} style={{ color: "#B9B3A6" }}>Hoje são uns 30 no mesmo trecho. No app, é depois daqui que entram o ranking e o cadastro do produto.</p>
    </Casca>
  );
}
