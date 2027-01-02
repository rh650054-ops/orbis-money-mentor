/* Without a bank: an example of the screen with it (labeled), how to connect, and what he gets.
   Only what the VANT does today; no figures about other sellers. */
import type { ReactNode } from "react";
import { AlertTriangle, FileText } from "lucide-react";
import { SeloVerificado } from "@/components/ranking/AvatarRanking";
import { COR, Secao } from "@/shared/components/vant-ui";
import { Pilula } from "@/shared/components/vant-status";
import { reais } from "../lib/textos";
import { BarraPartes, COR_PARTE, Ponto } from "./partes";
import { LinhaEntrada } from "./ultimas-entradas";

const EX = { banco: 210, dinheiro: 60, falta: 30 };

export function ExemploComBanco() {
  return (
    <Secao titulo="COM O BANCO LIGADO FICA ASSIM" id="sec-exemplo" acao={<Pilula tom="info">EXEMPLO</Pilula>}>
      <div className="flex items-end justify-between gap-2">
        <div><p className="text-[12px] font-bold" style={{ color: COR.apagado }}>caiu no banco hoje</p>
          <p className="text-[32px] font-black leading-[1.1] tracking-[-.02em] tabular-nums" style={{ color: COR.ok }}>{reais(EX.banco)}</p></div>
        <p className="text-[13px] font-bold mb-1 whitespace-nowrap" style={{ color: COR.suave }}>de {reais(EX.banco + EX.dinheiro + EX.falta)} vendidos</p>
      </div>
      <div className="mt-3"><BarraPartes partes={[{ valor: EX.banco, cor: COR_PARTE.banco }, { valor: EX.dinheiro, cor: COR_PARTE.dinheiro }, { valor: EX.falta, cor: COR_PARTE.falta, tracejada: true }]} /></div>
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 mt-2.5 text-[12px] font-bold" style={{ color: COR.suave }}>
        <span className="inline-flex items-center gap-1.5"><Ponto cor={COR_PARTE.banco} />{reais(EX.banco)} no banco</span>
        <span className="inline-flex items-center gap-1.5"><Ponto cor={COR_PARTE.dinheiro} />{reais(EX.dinheiro)} dinheiro</span>
        <span className="inline-flex items-center gap-1.5"><Ponto cor={COR_PARTE.falta} tracejada />{reais(EX.falta)} falta</span>
      </div>
      <div className="mt-2.5 -mb-2 divide-y divide-[#1b1a17]" style={{ borderTop: "1px solid #1b1a17" }}>
        <LinhaEntrada e={{ maq: false, nome: "Ana", valor: 12, hora: "14:32" }} />
        <LinhaEntrada e={{ maq: true, nome: null, valor: 18, hora: "14:20" }} />
      </div>
    </Secao>
  );
}

const Item = ({ icone, titulo, texto }: { icone: ReactNode; titulo: string; texto: string }) => (
  <div className="flex items-center gap-3 py-2.5">{icone}
    <div className="min-w-0"><p className="text-[14.5px] font-extrabold leading-snug">{titulo}</p><p className="text-[12.5px] leading-snug" style={{ color: COR.suave }}>{texto}</p></div>
  </div>
);
const PASSOS = [["Escolha o seu banco", "Na lista, dentro do app"], ["Autorize no app do banco", "Você libera só a leitura"], ["Pronto, a VANT confere", "Ela lê o que entra. Não move dinheiro."]] as const;

export function ComoLigar() {
  return (
    <Secao titulo="COMO LIGAR" id="sec-passos">
      <div className="divide-y divide-[#1b1a17] -my-2.5">
        {PASSOS.map(([a, b], i) => <Item key={a} titulo={a} texto={b} icone={<span className="w-8 h-8 rounded-full grid place-items-center shrink-0 text-[15px] font-black" style={{ background: COR.ouro, color: "#1A1200" }}>{i + 1}</span>} />)}
      </div>
    </Secao>
  );
}

const Quadrinho = ({ cor, children }: { cor: string; children: ReactNode }) => <span className="w-9 h-9 rounded-[11px] grid place-items-center shrink-0" style={{ background: cor }}>{children}</span>;

export function OQueGanha() {
  return (
    <Secao titulo="O QUE VOCÊ GANHA" id="sec-ganha">
      <div className="divide-y divide-[#1b1a17] -my-2.5">
        <Item titulo="Vê o que não caiu" texto="A falta aparece no mesmo dia" icone={<Quadrinho cor={`${COR.coral}1f`}><AlertTriangle className="w-[18px] h-[18px]" style={{ color: COR.coral }} /></Quadrinho>} />
        <Item titulo="Comprovante de renda" texto="PDF com o que caiu, mês a mês" icone={<Quadrinho cor={`${COR.ouro}1f`}><FileText className="w-[18px] h-[18px]" style={{ color: COR.ouro }} /></Quadrinho>} />
        <Item titulo="Selo no ranking" texto="Seu número com prova do banco" icone={<Quadrinho cor="rgba(0,149,246,.16)"><SeloVerificado size={20} /></Quadrinho>} />
      </div>
    </Secao>
  );
}
