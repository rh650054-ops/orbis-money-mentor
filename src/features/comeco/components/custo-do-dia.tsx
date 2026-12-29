/* First step of the closing: what was spent today. Saved as the day's costs, the same rows of the "Custo" button. */
import { useState, type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import { SemVendaNoIphone, soComAssinatura } from "@/shared/components/assinatura-loja";
import { ALVO_IOS } from "@/shared/lib/alvo";
import type { CustoDigitado } from "../api/use-gravar";
import { reais } from "../lib/dias";
import { Casca, Titulo } from "./casca";
import { Caixa, COR, Passador, Rotulo } from "./pecas";

const TIPOS = [
  { nome: "Mercadoria", categoria: "Mercadoria", icone: "📦" }, { nome: "Comida", categoria: "Alimentação", icone: "🍽️" },
  { nome: "Transporte", categoria: "Transporte", icone: "🚗" }, { nome: "Outro", categoria: "Outros", icone: "➕" },
] as const;

const CartaoPro: ComponentType<{ exemplo: boolean }> = ALVO_IOS ? SemVendaNoIphone : soComAssinatura(function CartaoPro({ exemplo }: { exemplo: boolean }) {
  const navigate = useNavigate();
  return (
    <Caixa ouro>
      <Rotulo cor={COR.ouro}>VANT Pro</Rotulo>
      <p className="text-[18px] font-extrabold mt-1">Cansou de anotar?</p>
      <p className="text-[14px] mt-1 leading-snug" style={{ color: COR.sub }}>Com o banco conectado, o que cai e o que sai da conta aparece aqui sozinho. Só o dinheiro vivo você anota.</p>
      {!exemplo && <button type="button" onClick={() => navigate("/planos")} className="min-h-[44px] text-[14px] font-extrabold" style={{ color: COR.ouro }}>ver como funciona ›</button>}
    </Caixa>
  );
}, "nada");

interface Props { exemplo?: boolean; jaAnotado?: number; salvando?: boolean; iniciais?: readonly number[]; onPronto: (custos: CustoDigitado[]) => void }

export function CustoDoDia({ exemplo = false, jaAnotado = 0, salvando = false, iniciais = [0, 0, 0, 0], onPronto }: Props) {
  const [valores, setValores] = useState<readonly number[]>(iniciais);
  const total = valores.reduce((a, b) => a + b, 0);
  return (
    <Casca rodape={
      <button type="button" className="orbis-cta w-full disabled:opacity-60" disabled={salvando}
        onClick={() => onPronto(TIPOS.map((t, i) => ({ ...t, valor: valores[i] ?? 0 })))}>
        {total > 0 ? `FORAM ${reais(total)}` : jaAnotado > 0 ? "SÓ ISSO MESMO" : "NÃO GASTEI NADA"}
      </button>
    }>
      {exemplo && <SeloTreino />}
      <Titulo linha={jaAnotado > 0 ? "Teve mais algum" : "Teve algum"} ouro="custo hoje?" />
      {jaAnotado > 0 && <p className="mt-2 text-[14px]" style={{ color: COR.sub }}>Já anotado: <b>{reais(jaAnotado)}</b></p>}
      <div className="mt-6 mb-5 space-y-2.5 text-left">
        {TIPOS.map((t, i) => (
          <div key={t.nome} className="flex items-center gap-3">
            <p className="flex-1 text-[16px] font-bold">{t.nome}</p>
            <div className="w-[196px]"><Passador compacto digitar nome={t.nome} valor={valores[i] ?? 0} mostrar={reais} passo={5} max={99_999} cor={valores[i] ? COR.ruim : COR.mudo}
              onMudar={(v) => setValores(valores.map((x, k) => (k === i ? v : x)))} /></div>
          </div>
        ))}
      </div>
      <CartaoPro exemplo={exemplo} />
    </Casca>
  );
}

export function SeloTreino() {
  return <p className="mb-3 text-[11px] font-extrabold uppercase tracking-[.14em]" style={{ color: COR.ok }}>Treino · números de exemplo</p>;
}
