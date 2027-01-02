/* Title of the Vender tab. The space on the right is where the VANT IA button sits on the phone. */
import { COR } from "@/shared/components/vant-ui";
import { Pilula } from "@/shared/components/vant-status";
import { SeloVerificado } from "@/components/ranking/AvatarRanking";

export function Cabecalho({ verificado, pro, diasDeTeste, assinaEssencial }: { verificado?: boolean; pro?: boolean; diasDeTeste?: number | null; assinaEssencial?: boolean }) {
  return (
    <header className="px-1 pr-14 md:pr-1">
      <p className="flex items-center gap-2 h-6">
        <span className="text-[10.5px] font-black tracking-[.16em]" style={{ color: COR.apagado }}>VENDER</span>
        {pro ? <Pilula tom="ok">PRO ATIVO</Pilula>
          : assinaEssencial ? <Pilula tom="neutro">VANT ESSENCIAL</Pilula>
          : typeof diasDeTeste === "number" ? <Pilula tom="atencao">{diasDeTeste === 0 ? "TESTE · ACABA HOJE" : diasDeTeste === 1 ? "TESTE · FALTA 1 DIA" : `TESTE · FALTAM ${diasDeTeste} DIAS`}</Pilula> : null}
      </p>
      <h1 className="text-[23px] font-black leading-tight tracking-[-.02em] flex items-center gap-1.5">Vendas Conectadas {verificado && <SeloVerificado size={18} />}</h1>
    </header>
  );
}
