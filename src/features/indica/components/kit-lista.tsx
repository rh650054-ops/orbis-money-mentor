import { Copy, Download, MessageCircle } from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { compartilharArquivo } from "@/shared/lib/compartilhar";
import { abrirLinkExterno } from "@/shared/lib/link-externo";
import type { Material } from "../types";

const GRUPOS: { tipo: Material["tipo"]; nome: string }[] = [
  { tipo: "story", nome: "Banners para Stories" },
  { tipo: "whatsapp", nome: "Imagens para WhatsApp" },
  { tipo: "mensagem", nome: "Mensagens prontas" },
  { tipo: "video", nome: "Vídeos de divulgação" },
];

/** {link} in a ready message becomes the seller's own link. */
export const comLink = (texto: string | null, link: string) => (texto ?? "").split("{link}").join(link);

async function compartilharMaterial(m: Material, link: string) {
  try {
    const r = await fetch(m.arquivo!);
    const blob = await r.blob();
    const ext = (m.arquivo!.split("?")[0]!.split(".").pop() ?? "png").slice(0, 4);
    await compartilharArquivo(blob, `vant-${m.id}.${ext}`, { titulo: m.titulo, texto: comLink(m.texto, link) || undefined });
  } catch {
    toast({ title: "Não deu pra baixar agora. Tente de novo." });
  }
}

export function KitLista({ itens, link }: { itens: Material[]; link: string }) {
  if (itens.length === 0) {
    return <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">A equipe VANT está preparando os materiais. Enquanto isso, compartilhe seu link pelo painel.</p>;
  }
  const botao = "h-9 px-3 rounded-lg border border-border text-xs font-bold inline-flex items-center gap-1.5";
  return (
    <div className="space-y-5">
      {GRUPOS.map((g) => {
        const doGrupo = itens.filter((m) => m.tipo === g.tipo);
        if (doGrupo.length === 0) return null;
        return (
          <section key={g.tipo} aria-label={g.nome} className="space-y-2">
            <h2 className="text-[11px] font-extrabold tracking-[0.12em] text-muted-foreground">{g.nome.toUpperCase()}</h2>
            {doGrupo.map((m) => (
              <div key={m.id} className="rounded-xl border border-border bg-card p-3 space-y-2">
                <b className="block text-sm">{m.titulo}</b>
                {m.tipo === "mensagem" && <p className="text-sm text-muted-foreground whitespace-pre-line">{comLink(m.texto, link)}</p>}
                {m.arquivo && m.tipo !== "video" && <img src={m.arquivo} alt={m.titulo} loading="lazy" className="w-full max-h-56 object-contain rounded-lg bg-muted" />}
                {m.arquivo && m.tipo === "video" && <video src={m.arquivo} controls preload="metadata" className="w-full rounded-lg bg-muted" />}
                <div className="flex gap-2">
                  {m.tipo === "mensagem" ? (
                    <>
                      <button type="button" className={botao} onClick={() => navigator.clipboard.writeText(comLink(m.texto, link)).then(() => toast({ title: "Mensagem copiada" }))}><Copy className="w-3.5 h-3.5" /> Copiar</button>
                      <button type="button" className={botao} onClick={() => abrirLinkExterno(`https://wa.me/?text=${encodeURIComponent(comLink(m.texto, link))}`)}><MessageCircle className="w-3.5 h-3.5" /> WhatsApp</button>
                    </>
                  ) : (
                    <button type="button" className={botao} onClick={() => compartilharMaterial(m, link)}><Download className="w-3.5 h-3.5" /> Baixar ou compartilhar</button>
                  )}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
