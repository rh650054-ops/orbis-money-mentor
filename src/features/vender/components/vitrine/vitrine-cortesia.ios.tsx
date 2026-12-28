/* Courtesy Pro without a paid bank, on the iPhone: no price and no way to pay here, only the support. */
import { ExternalLink, Landmark } from "lucide-react";
import { COR } from "@/shared/components/vant-ui";
import { abrirLinkExterno } from "@/shared/lib/link-externo";

const SUPORTE = "https://wa.me/5511915054830?text=" + encodeURIComponent("Oi! Tenho o VANT Pro de cortesia e quero ligar o banco (Open Finance).");

export function VitrineCortesia(_: { email?: string | null }) {
  return (
    <section className="rounded-[22px] p-5 text-center" style={{ background: "linear-gradient(170deg,#1a1305,#0e0e10 70%)", border: "1px solid rgba(245,184,0,.42)", color: COR.texto }} aria-label="Ligar banco">
      <span className="mx-auto w-12 h-12 rounded-[14px] flex items-center justify-center" style={{ background: "rgba(245,184,0,.14)" }}><Landmark className="w-6 h-6" style={{ color: COR.ouro }} /></span>
      <p className="text-[10px] font-black tracking-[.16em] mt-3" style={{ color: COR.ouro }}>SEU VANT PRO É CORTESIA</p>
      <p className="text-[20px] font-black mt-1 leading-tight">A conexão com o banco não vem na cortesia</p>
      <p className="text-[12.5px] mt-2 leading-relaxed" style={{ color: COR.suave }}>Quer ligar o seu banco? Fale com o suporte da VANT.</p>
      <button type="button" onClick={() => void abrirLinkExterno(SUPORTE)}
        className="mt-4 w-full h-12 rounded-[14px] inline-flex items-center justify-center gap-2 text-[14px] font-black" style={{ background: COR.ouro, color: "#1A1200" }}>
        <ExternalLink className="w-4 h-4" /> Falar com o suporte
      </button>
    </section>
  );
}
