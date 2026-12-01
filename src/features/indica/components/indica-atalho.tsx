import { useNavigate } from "react-router-dom";
import { ChevronRight, Handshake } from "lucide-react";
import { ehAppDaLoja } from "@/shared/lib/platform";
import { useIndicaPainel } from "../api/use-indica";

/** First line of the Profile tools: gold, handshake, "Ganhe indicando". */
export function IndicaAtalho() {
  const navigate = useNavigate();
  const painel = useIndicaPainel();
  // web first: the store apps get it only after Rick validates App Store / Google Play compliance.
  // No answer from the server (program not open for this account, or not deployed): no line.
  if (ehAppDaLoja() || !painel.data) return null;
  return (
    <button
      type="button"
      onClick={() => navigate("/indica")}
      className="w-full text-left rounded-xl border border-primary/45 bg-gradient-to-br from-primary/15 to-transparent p-4 flex items-center gap-4 transition-transform active:scale-[0.99]"
    >
      <span className="w-11 h-11 rounded-full bg-primary text-primary-foreground grid place-items-center shrink-0">
        <Handshake className="w-5 h-5" aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block font-semibold text-foreground">VANT Indica</span>
        <span className="block text-xs text-primary/90">Ganhe indicando</span>
      </span>
      <ChevronRight className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
    </button>
  );
}
