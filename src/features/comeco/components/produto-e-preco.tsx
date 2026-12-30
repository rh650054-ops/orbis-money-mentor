import { useState } from "react";
import { Check } from "lucide-react";
import type { PrimeiroProduto } from "../api/use-gravar";
import { reais } from "../lib/dias";
import { PRODUTOS, type NomeProduto } from "../lib/plano-do-comeco";
import { Casca, Titulo } from "./casca";
import { Caixa, CARTAO_LIGADO, Fichas, Passador, Rotulo } from "./pecas";

export function ProdutoEPreco({ onPronto }: { onPronto: (p: PrimeiroProduto) => void }) {
  const [id, setId] = useState<NomeProduto | null>(null);
  const [outro, setOutro] = useState("");
  const [preco, setPreco] = useState(10);
  const escolhido = PRODUTOS.find((p) => p.id === id);
  const nome = id === "Outro" ? outro.trim() || "Meu produto" : id ?? "";
  return (
    <Casca passo={1} rodape={
      <button type="button" className="orbis-cta w-full disabled:opacity-40" disabled={!escolhido} onClick={() => escolhido && onPronto({ nome, emoji: escolhido.emoji, preco })}>CONTINUAR</button>
    }>
      <Titulo linha="O que você vende," ouro="e por quanto?" />
      {/* three and two: the names always fit, on any phone */}
      <div className="mt-[clamp(16px,3dvh,28px)] grid grid-cols-6 gap-3" role="group" aria-label="Produto">
        {PRODUTOS.map((p, i) => {
          const ligado = p.id === id;
          return (
            <button key={p.id} type="button" aria-pressed={ligado} onClick={() => { setId(p.id); setPreco(p.preco); }}
              className={`orbis-press relative rounded-[22px] pt-[clamp(10px,2.2dvh,20px)] pb-[clamp(8px,1.8dvh,16px)] ${i < 3 ? "col-span-2" : "col-span-3"}`} style={ligado ? CARTAO_LIGADO : { background: "linear-gradient(170deg,#191919,#0C0C0C)", border: "1.5px solid rgba(255,255,255,.10)" }}>
              <span aria-hidden key={String(ligado)} className={`mx-auto flex items-center justify-center w-[60px] h-[clamp(44px,6.6dvh,60px)] rounded-full text-[32px] leading-none ${ligado ? "vant-pula" : ""}`}
                style={{ background: ligado ? "radial-gradient(circle, rgba(245,184,0,.45), rgba(245,184,0,.05) 72%)" : "radial-gradient(circle, rgba(255,255,255,.09), transparent 72%)" }}>{p.emoji}</span>
              <span className="block mt-2 text-[16px] font-extrabold" style={{ color: ligado ? "#FFE49A" : "#F4F1EA" }}>{p.id}</span>
              {ligado && <span aria-hidden className="vant-pula absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center" style={{ background: "#F5B800", color: "#1A1200" }}><Check size={13} strokeWidth={4} /></span>}
            </button>
          );
        })}
      </div>
      {id === "Outro" && (
        <input type="text" value={outro} maxLength={40} onChange={(e) => setOutro(e.target.value)} placeholder="Escreve o nome" aria-label="Nome do produto"
          className="mt-2.5 w-full h-12 rounded-[14px] px-4 text-[16px] font-semibold outline-none" style={{ background: "#101010", border: "1px solid rgba(245,184,0,.45)" }} />
      )}
      {escolhido && (
        <div key="preco" className="vant-sobe mt-[clamp(10px,1.8dvh,16px)]"><Caixa ouro>
          <div className="text-center"><Rotulo cor="#F5B800">Preço de cada venda</Rotulo></div>
          <div className="mt-2 mb-3"><Passador nome="preço" valor={preco} mostrar={reais} onMudar={setPreco} min={1} max={9999} digitar /></div>
          <Fichas nome="Preços comuns" opcoes={[5, 10, 15, 20].map((v) => ({ id: v, texto: `R$ ${v}` }))} valor={preco} onEscolher={setPreco} />
        </Caixa></div>
      )}
    </Casca>
  );
}
