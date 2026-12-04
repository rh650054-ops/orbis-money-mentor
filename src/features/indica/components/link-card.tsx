import { Link } from "react-router-dom";
import { ChevronRight, MessageCircle, Sparkles } from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { abrirLinkExterno } from "@/shared/lib/link-externo";
import { mensagemConvite } from "../lib/pix";

export function LinkCard({ link }: { link: string }) {
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); toast({ title: "Link copiado" }); }
    catch { toast({ title: "Não deu pra copiar. Segure o link para copiar." }); }
  };
  const whatsapp = () => abrirLinkExterno(`https://wa.me/?text=${encodeURIComponent(mensagemConvite(link))}`);
  return (
    <section aria-label="Seu link" className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <span className="text-[11px] font-extrabold tracking-[0.12em] text-muted-foreground">SEU LINK</span>
      <div className="flex items-center gap-2 rounded-xl bg-background border border-border p-3">
        <span className="flex-1 min-w-0 truncate text-sm font-semibold">{link.replace(/^https?:\/\//, "")}</span>
        <button type="button" onClick={copiar} className="h-9 px-3 rounded-lg bg-primary/15 text-primary text-sm font-extrabold">Copiar</button>
      </div>
      <button type="button" onClick={whatsapp} className="w-full h-12 rounded-xl bg-[#25d366] text-[#04210f] font-extrabold text-[14.5px] inline-flex items-center justify-center gap-2">
        <MessageCircle className="w-[18px] h-[18px]" /> Compartilhar no WhatsApp
      </button>
      <Link to="/indica/kit" className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm font-semibold">
        <Sparkles className="w-4 h-4 text-primary" /> <span className="flex-1">Kit de divulgação</span> <ChevronRight className="w-4 h-4 text-muted-foreground" />
      </Link>
    </section>
  );
}
