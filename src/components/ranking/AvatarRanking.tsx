import { CSSProperties, ReactNode, useEffect, useState } from "react";
import { fotoValida } from "@/shared/lib/avatar";
import { presenceInfo } from "@/shared/lib/presence";

/** "Jade Prado" → "JP", "Nick" → "N". Empty when the name has no letter or number. */
export function iniciais(nome: string | null | undefined): string {
  return (nome ?? "").trim().split(/\s+/).flatMap((p) => p.match(/[\p{L}\p{N}]/u)?.[0] ?? []).filter((_, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase();
}

/**
 * Foto do vendedor no ranking. Se nao tem foto valida OU a foto falhar ao
 * carregar (link morto, 403, arquivo apagado), entram as INICIAIS na cor da liga
 * (Rick, 02/01/2027: com o escudo no lugar, todo mundo sem foto ficava igual).
 * Sem nome nenhum, cai no escudo da liga.
 */
export function AvatarRanking({
  url, name, imgClassName, imgStyle, icon, iconClassName, iconStyle, lazy,
}: {
  url: string | null | undefined;
  name: string | null | undefined;
  imgClassName?: string;
  imgStyle?: CSSProperties;
  icon: string;
  iconClassName?: string;
  iconStyle?: CSSProperties;
  lazy?: boolean;
}) {
  const src = fotoValida(url);
  const [erro, setErro] = useState(false);
  useEffect(() => { setErro(false); }, [src]);
  if (src && !erro) {
    return (
      <img
        src={src}
        alt={name || ""}
        loading={lazy ? "lazy" : undefined}
        decoding="async"
        onError={() => setErro(true)}
        className={imgClassName}
        style={imgStyle}
      />
    );
  }
  const letras = iniciais(name);
  if (letras) {
    const cor = String(imgStyle?.borderColor ?? "#F5B800");
    return (
      <svg viewBox="0 0 100 100" role="img" aria-label={name || ""} className={imgClassName}
        style={{ ...imgStyle, background: `radial-gradient(circle at 50% 25%, ${cor}38, #101014 75%)` }}>
        <text x="50" y="51" textAnchor="middle" dominantBaseline="central" fontSize="38" fontWeight="900" fill={cor}>{letras}</text>
      </svg>
    );
  }
  return <img src={icon} alt={name || ""} className={iconClassName} style={iconStyle} />;
}

/** Small league shield on the corner of the photo (podium and duel). The parent must be `relative`. */
export function EscudoNoCanto({ icon, tamanho }: { icon: string; tamanho: number }) {
  const lado = Math.round(tamanho * 0.42);
  return (
    <img src={icon} alt="" aria-hidden className="absolute object-contain pointer-events-none"
      style={{ width: lado, height: lado, right: -lado * 0.28, bottom: -lado * 0.2, filter: "drop-shadow(0 0 5px #000) drop-shadow(0 1px 2px #000)" }} />
  );
}

/** Green dot on the photo: in the DEFCON right now. Who is out gets no dot there: `Presenca` says it in words. */
export function BolinhaOnline({ online, className, style }: { online: boolean; className?: string; style?: CSSProperties }) {
  if (!online) return null;
  return <span data-testid="no-defcon" className={`absolute rounded-full border-2 ${className ?? ""}`} style={{ background: "#22c55e", ...style }} />;
}

/** Online or not, in words (Rick, 02/01/2027: the podium and the duel did not say it): green "no DEFCON", or
 *  grey "ativo há 5h". Nothing for who never opened a DEFCON. */
export function Presenca({ visto, className }: { visto: string | null | undefined; className?: string }) {
  const { online, label } = presenceInfo(visto);
  if (!label) return null;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-[10px] ${online ? "font-black" : "font-semibold"} ${className ?? ""}`} style={{ color: online ? "#4ade80" : "#a1a1aa" }}>
      <span aria-hidden className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: online ? "#22c55e" : "#6b7280", boxShadow: online ? "0 0 6px #22c55e" : undefined }} />
      {online ? "no DEFCON" : label}
    </span>
  );
}

/** Selo de verificado no estilo do Instagram (Rick, 02/10/2026): estrela azul
 *  serrilhada com check branco, ao lado do nome. Quem tem é quem ligou o banco. */
const ESTRELA = "M12 1.5l2.6 2.3 3.4-.6.6 3.4 3.1 1.6-1.6 3.1 1.6 3.1-3.1 1.6-.6 3.4-3.4-.6L12 22.5l-2.6-2.3-3.4.6-.6-3.4-3.1-1.6 1.6-3.1-1.6-3.1 3.1-1.6.6-3.4 3.4.6z";
export function SeloVerificado({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label="Verificado"
      className={className}
      style={{ width: size, height: size, display: "inline-block", verticalAlign: "middle", flexShrink: 0 }}
    >
      <path fill="#0095F6" d={ESTRELA} />
      <path d="M8 12.5l2.6 2.6L16.5 9" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** "Gabriel Alves de Oliveira" → "Gabriel O." — short enough for the verified badge to fit (Rick, 30/10). */
export function nomeCurto(nome: string | null | undefined): string {
  const partes = (nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "Vendedor";
  const ultimo = partes.length > 1 ? partes[partes.length - 1] : undefined;
  return ultimo ? `${partes[0]} ${ultimo.charAt(0).toUpperCase()}.` : partes[0]!;
}

/** Name + verified badge: the NAME truncates, the badge never gets cut by the "…". */
export function NomeComSelo({ nome, verificado, curto, centro, seloSize, className, style, children }: {
  nome: string | null | undefined; verificado?: boolean; curto?: boolean; centro?: boolean; seloSize?: number;
  className?: string; style?: CSSProperties; children?: ReactNode;
}) {
  return (
    <p className={`flex items-center min-w-0 ${centro ? "justify-center" : ""} ${className ?? ""}`} style={style}>
      <span className="truncate min-w-0">{curto ? nomeCurto(nome) : (nome || "Vendedor")}</span>
      {verificado && <SeloVerificado className="ml-1 shrink-0" size={seloSize} />}
      {children}
    </p>
  );
}
