import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { type Parcial, SOM_VENDA, agendar } from "@/shared/lib/feedback-venda";
import { type Escolha, lerEscolha } from "../lib/chave";
import { escolher } from "../lib/ligar";
import { carregarSomDoVideo, tocarSomDoVideo } from "../lib/som-do-video";
import { SOM_DE_HOJE_IPHONE, SOM_DE_HOJE_SITE } from "../lib/sons-antigos";

const partes = (som: readonly Parcial[]) => (c: AudioContext) => agendar(c, som);
const NOVOS: { id: Escolha; nome: string; frase: string; toca: (c: AudioContext) => void }[] = [
  { id: "video", nome: "1. Som do vídeo", frase: "O recorte do vídeo que você mandou.", toca: tocarSomDoVideo },
  { id: "vant", nome: "2. Som da VANT", frase: "Caixa registradora feita só pra VANT.", toca: partes(SOM_VENDA) },
];
const DE_HOJE = [
  { nome: "Hoje no site e no Android", toca: partes(SOM_DE_HOJE_SITE) },
  { nome: "Hoje no iPhone", toca: partes(SOM_DE_HOJE_IPHONE) },
];

/** Listening page of the test link: no login, registers nothing. */
export default function TesteSomPage() {
  const ctx = useRef<AudioContext | null>(null);
  const [escolha, setEscolha] = useState<Escolha>(lerEscolha);
  const [temVideo, setTemVideo] = useState<boolean | null>(null);
  useEffect(() => { void carregarSomDoVideo().then(setTemVideo); }, []);

  const ouvir = async (toca: (c: AudioContext) => void) => {
    ctx.current ??= new AudioContext();
    if (ctx.current.state !== "running") await ctx.current.resume().catch(() => { /* stays silent */ });
    toca(ctx.current);
  };
  const usar = async (e: Escolha) => { if (await escolher(e)) setEscolha(e); };

  return (
    <main className="mx-auto min-h-dvh max-w-md space-y-4 bg-background p-5 pb-10 text-foreground">
      <h1 className="text-2xl font-bold">Som de venda: teste</h1>
      <p className="text-sm text-muted-foreground">Tire o celular do silencioso e aumente o volume. Ouvir aqui não registra venda.</p>
      {NOVOS.map((s) => {
        const falta = s.id === "video" && temVideo !== true;
        return (
          <section key={s.id} className="space-y-3 rounded-2xl border border-border bg-card p-4">
            <div>
              <h2 className="text-lg font-semibold">{s.nome}</h2>
              <p className="text-sm text-muted-foreground">
                {s.id === "video" && temVideo === false ? "Abra pelo link completo que o Claude mandou pra ouvir este." : s.frase}
              </p>
            </div>
            <Button className="h-14 w-full text-base" disabled={falta} onClick={() => void ouvir(s.toca)}>
              <Play className="mr-2 h-5 w-5" /> Ouvir
            </Button>
            <Button variant="outline" className="w-full" disabled={falta} aria-pressed={escolha === s.id} onClick={() => void usar(s.id)}>
              {escolha === s.id ? "Em uso no app deste link" : "Usar no app deste link"}
            </Button>
          </section>
        );
      })}
      <section className="space-y-2 rounded-2xl border border-border p-4">
        <h2 className="text-sm font-semibold text-muted-foreground">Pra comparar</h2>
        {DE_HOJE.map((s) => (
          <Button key={s.nome} variant="ghost" className="w-full justify-start" onClick={() => void ouvir(s.toca)}>
            <Play className="mr-2 h-4 w-4" /> {s.nome}
          </Button>
        ))}
      </section>
      <p className="text-sm text-muted-foreground">
        Se você entrar no app por este link e registrar uma venda, ela conta de verdade na sua conta.
      </p>
    </main>
  );
}
