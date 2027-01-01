/* The AI permission at a glance (Rick, 01/01/2027: "olha que escroto como está isso de termos e permissões").
   What goes, who receives it and who decides, all on the first view, with both companies named
   (App Store 5.1.2(i): say where personal data goes, third-party AI included, and ask before sending).
   The full list per feature is one tap away, in TextoIa. */
import { Building2, Send, ToggleRight, type LucideIcon } from "lucide-react";

const OURO = "#F5B800", TEXTO = "#F4F1EA", SUAVE = "#B9B3A6";
/** Every kind of data the rows of TextoIa list. */
export const TIPOS_DE_DADO = ["Apelido", "Vendas e metas", "Finanças e contas", "Banco", "Produtos", "Mensagens", "Voz", "Fotos", "Cidade", "Ranking", "Extratos e arquivos"] as const;

function Linha({ icone: Icone, titulo, children }: { icone: LucideIcon; titulo: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 px-3.5 py-3">
      <span aria-hidden className="flex-none w-9 h-9 rounded-[11px] flex items-center justify-center" style={{ background: "rgba(245,184,0,.12)", border: "1px solid rgba(245,184,0,.35)", color: OURO }}><Icone size={18} strokeWidth={2.3} /></span>
      <div className="flex-1 min-w-0 text-left">
        <b className="block text-[14.5px] font-extrabold leading-tight" style={{ color: TEXTO }}>{titulo}</b>
        <div className="text-[13px] leading-snug mt-0.5" style={{ color: SUAVE }}>{children}</div>
      </div>
    </li>
  );
}

export function ResumoIa() {
  return (
    <ul className="rounded-[20px] divide-y divide-white/[.07]" style={{ background: "linear-gradient(170deg,#191919,#0C0C0C)", border: "1px solid rgba(255,255,255,.10)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.05)" }}>
      <Linha icone={Send} titulo="O que é enviado">
        Só o que cada função precisa:
        <span className="flex flex-wrap gap-1.5 mt-1.5">
          {TIPOS_DE_DADO.map((d) => <span key={d} className="rounded-full px-2 py-[3px] text-[11.5px] font-bold leading-none" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.10)", color: "#E4DFD3" }}>{d}</span>)}
        </span>
      </Linha>
      <Linha icone={Building2} titulo="Quem recebe">
        <b style={{ color: TEXTO }}>Anthropic (Claude)</b> e <b style={{ color: TEXTO }}>OpenAI (ChatGPT)</b>, empresas de IA dos EUA.
      </Linha>
      <Linha icone={ToggleRight} titulo="Você decide">
        Sem autorizar, nada é enviado e o resto da VANT funciona igual. Dá pra mudar em Minha Conta.
      </Linha>
    </ul>
  );
}
