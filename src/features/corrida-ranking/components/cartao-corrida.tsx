/* One person of the race. The photo is the one of the ranking; without a photo, the initial. */
import { memo, useState, type CSSProperties } from "react";
import { fotoValida } from "@/shared/lib/avatar";

const reais = (n: number) => `R$ ${Math.round(n).toLocaleString("pt-BR")}`;

export function Foto({ url, nome, tamanho }: { url: string | null | undefined; nome: string; tamanho: number }) {
  const src = url?.startsWith("data:image/") ? url : fotoValida(url);
  const [erro, setErro] = useState(false);
  const base: CSSProperties = { width: tamanho, height: tamanho, borderRadius: tamanho / 2, flex: "none" };
  if (src && !erro) return <img src={src} alt="" decoding="async" onError={() => setErro(true)} className="object-cover" style={base} />;
  return (
    <span aria-hidden className="flex items-center justify-center font-extrabold" style={{ ...base, background: "#3A342A", color: "#F4F1EA", fontSize: Math.round(tamanho * 0.42) }}>
      {(nome.trim()[0] ?? "V").toUpperCase()}
    </span>
  );
}

interface Props { lugar: number; nome: string; foto: string | null | undefined; total: number; d: number; altura: number }

export const CartaoCorrida = memo(function CartaoCorrida({ lugar, nome, foto, total, d, altura }: Props) {
  // while it crosses behind the person's card it shrinks and fades
  const perto = 1 - Math.min(1, Math.abs(d));
  return (
    <div className="absolute left-3 right-3 h-[54px] rounded-[16px] flex items-center gap-3 px-3.5"
      style={{ top: `calc(50% - 27px)`, transform: `translateY(${d * altura}px) scale(${1 - 0.1 * perto})`, opacity: 1 - 0.6 * perto, background: "#121212", border: "1px solid #242424", willChange: "transform" }}>
      <span className="orbis-num w-[46px] text-[14px] font-extrabold" style={{ color: "#8F897C" }}>{lugar}º</span>
      <Foto url={foto} nome={nome} tamanho={34} />
      <span className="flex-1 min-w-0 truncate text-left text-[15px] font-bold">{nome}</span>
      <span className="orbis-num text-[15px] font-bold">{reais(total)}</span>
    </div>
  );
});

export function CartaoDaPessoa({ lugar, foto, total, desce }: { lugar: number; foto: string | null | undefined; total: number; desce: boolean }) {
  const cor = desce ? "#E5737F" : "#F5B800";
  return (
    <div className="absolute left-0 right-0 z-[3] h-[66px] rounded-[18px] flex items-center gap-3 px-3.5"
      style={{ top: `calc(50% - 33px)`, border: `2px solid ${cor}`, background: desce ? "linear-gradient(90deg,#33141A,#170A0D)" : "linear-gradient(90deg,#3A2C06,#1A1406)", boxShadow: `0 0 36px ${desce ? "rgba(229,115,127,.3)" : "rgba(245,184,0,.35)"}` }}>
      <span className="orbis-num w-[56px] text-[18px] font-black" style={{ color: cor }}>{lugar}º</span>
      <Foto url={foto} nome="Você" tamanho={42} />
      <span className="flex-1 text-left text-[18px] font-black">Você</span>
      <span className="orbis-num text-[18px] font-black">{reais(total)}</span>
    </div>
  );
}
