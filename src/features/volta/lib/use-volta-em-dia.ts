/* The closing of the day is when the last sale changes: reads the state again and, on a phone that is
   called, rewrites the words, so the next pause never opens with the text of the previous one. */
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { guardarTextos } from "@/features/comeco";
import { useVolta, voltaKeys } from "../api/use-volta";
import { textosDaVolta } from "./textos";

export function useVoltaEmDia(userId: string, /** every sale already reached the server */ pronto: boolean, vez: number) {
  const qc = useQueryClient();
  const { data: v } = useVolta(userId);
  useEffect(() => { if (pronto) void qc.invalidateQueries({ queryKey: voltaKeys.byUser(userId) }); }, [qc, userId, pronto, vez]);
  useEffect(() => { if (v?.tem_aviso) void guardarTextos({ lista: textosDaVolta(v) }); }, [v]);
}
