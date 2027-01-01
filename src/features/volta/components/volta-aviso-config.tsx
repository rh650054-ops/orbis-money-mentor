/* Configurações: the switch of the call. Only for whoever has the feature and a phone that can receive it. */
import { BellRing } from "lucide-react";
import { avisar } from "@/shared/lib/avisar";
import { Card, CardContent } from "@/shared/ui/card";
import { Switch } from "@/shared/ui/switch";
import { useVolta } from "../api/use-volta";
import { podeReceber, useAvisoDeVolta } from "../lib/use-aviso-de-volta";

export function VoltaAvisoConfig({ userId }: { userId: string | undefined }) {
  const { data: v } = useVolta(userId);
  const aviso = useAvisoDeVolta(userId, v);
  if (!v || (!v.tem_aviso && !podeReceber(v))) return null;
  const mudar = async (ligar: boolean) => {
    try {
      if (!ligar) await aviso.desligar();
      else if ((await aviso.pedir()) !== "liberado") avisar.usuario("O celular não liberou o aviso.", null, "volta: aviso negado");
    } catch (e) { avisar.usuario("Não consegui mudar o aviso. Tenta de novo.", e, "volta: ligar em configurações"); }
  };
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-muted/40 flex items-center justify-center text-primary"><BellRing className="w-5 h-5" /></div>
        <div className="flex-1">
          <p className="font-semibold">Me chamar se eu parar de vender</p>
          <p className="text-xs text-muted-foreground">No 3º e no 7º dia de trabalho sem venda. Folga não conta.</p>
        </div>
        <Switch checked={v.tem_aviso} disabled={aviso.salvando} onCheckedChange={(x) => void mudar(x)} aria-label="Me chamar se eu parar de vender" />
      </CardContent>
    </Card>
  );
}
