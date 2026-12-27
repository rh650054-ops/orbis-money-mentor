import { useState } from "react";
import type { PrimeiroProduto } from "../api/use-gravar";
import { reais } from "../lib/dias";
import { PRODUTOS, type NomeProduto } from "../lib/plano-do-comeco";
import { Casca, Titulo } from "./casca";
import { Fichas, Passador, Rotulo } from "./pecas";

export function ProdutoEPreco({ onPronto }: { onPronto: (p: PrimeiroProduto) => void }) {
  const [id, setId] = useState<NomeProduto | null>(null);
  const [outro, setOutro] = useState("");
  const [preco, setPreco] = useState(10);
  const escolhido = PRODUTOS.find((p) => p.id === id);
  const nome = id === "Outro" ? outro.trim() || "Meu produto" : id ?? "";
  return (
    <Casca rodape={
      <button type="button" className="orbis-cta w-full disabled:opacity-40" disabled={!escolhido} onClick={() => escolhido && onPronto({ nome, emoji: escolhido.emoji, preco })}>CONTINUAR</button>
    }>
      <Titulo linha="O que você vende," ouro="e por quanto?" />
      <div className="mt-8 space-y-2.5 text-left">
        <Rotulo>Produto</Rotulo>
        <Fichas nome="Produto" opcoes={PRODUTOS.map((p) => ({ id: p.id, texto: p.id }))} valor={id}
          onEscolher={(v) => { setId(v); setPreco(PRODUTOS.find((p) => p.id === v)?.preco ?? 10); }} />
        {id === "Outro" && (
          <input type="text" value={outro} maxLength={40} onChange={(e) => setOutro(e.target.value)} placeholder="Escreve o nome" aria-label="Nome do produto"
            className="w-full h-12 rounded-[14px] px-4 text-[16px] font-semibold outline-none" style={{ background: "#101010", border: "1px solid rgba(245,184,0,.45)" }} />
        )}
      </div>
      <div className="mt-8 space-y-2.5 text-left">
        <Rotulo>Preço de cada venda</Rotulo>
        <Passador nome="preço" valor={preco} mostrar={reais} onMudar={setPreco} min={1} max={9999} digitar />
        <Fichas nome="Preços comuns" opcoes={[5, 10, 15, 20].map((v) => ({ id: v, texto: `R$ ${v}` }))} valor={preco} onEscolher={setPreco} />
      </div>
    </Casca>
  );
}
