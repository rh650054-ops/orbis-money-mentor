import { MapPinOff, RotateCcw } from "lucide-react";
import { CARTAO, GOLD, LINHA, TXT2 } from "./caca-lib";

const bloco = "motion-safe:animate-pulse";
/** Same shape as the answer, so nothing jumps when it arrives. */
export function Buscando() {
  return (
    <div role="status" className="space-y-3">
      <div className={`h-[220px] rounded-[18px] ${bloco}`} style={CARTAO} />
      <p className="text-[14px] text-center py-1" style={{ color: TXT2 }}>Cruzando semáforos reais com as vendas dos vendedores da Vant…</p>
      <div className="rounded-[22px] overflow-hidden" style={CARTAO}>
        {[62, 48, 56].map((w, i) => (
          <div key={w} className={`flex gap-3 px-4 py-4 ${bloco}`} style={i ? { borderTop: `1px solid ${LINHA}` } : undefined}>
            <span className="w-9 h-9 rounded-[11px]" style={{ background: "#242424" }} />
            <span className="flex-1 space-y-2.5 pt-1"><span className="block h-4 rounded" style={{ background: "#242424", width: `${w}%` }} /><span className="block h-3 rounded" style={{ background: "#1b1b1b", width: "80%" }} /></span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Falhou({ deNovo }: { deNovo: () => void }) {
  return (
    <div role="alert" className="rounded-[22px] px-5 py-6 text-center" style={CARTAO}>
      <p className="text-[17px] text-foreground font-extrabold">Não consegui buscar os semáforos agora</p>
      <p className="text-[14px] leading-relaxed mt-1.5" style={{ color: TXT2 }}>A busca falhou. Não quer dizer que não tem semáforo por aqui.</p>
      <button type="button" onClick={deNovo} className="orbis-cta w-full mt-5"><RotateCcw className="w-4 h-4" strokeWidth={2.6} /> TENTAR DE NOVO</button>
    </div>
  );
}

export function Vazio({ maior, onMaior }: { maior: number | null; onMaior: (r: number) => void }) {
  return (
    <div className="rounded-[22px] px-5 py-6 text-center" style={CARTAO}>
      <MapPinOff className="w-7 h-7 mx-auto" style={{ color: TXT2 }} />
      <p className="text-[17px] text-foreground font-extrabold mt-3">Nenhum semáforo mapeado por aqui</p>
      <p className="text-[14px] leading-relaxed mt-1.5" style={{ color: TXT2 }}>{maior ? "Aumenta o raio ou busca por uma avenida principal." : "Busca por uma avenida principal."}</p>
      {maior && <button type="button" onClick={() => onMaior(maior)} className="orbis-press w-full h-[52px] mt-5 rounded-[16px] text-[15px] font-black" style={{ border: `1px solid ${GOLD}88`, color: GOLD }}>Buscar em {maior} km</button>}
    </div>
  );
}
