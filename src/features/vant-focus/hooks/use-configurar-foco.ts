/* Opening the VANT Focus setup, the same way from the DEFCON start row and from the seal during the
   DEFCON (10/12/2026, homologation of build 48). iPhone: never-asked permission → onboarding first,
   then Apple's permission, then the native setup; otherwise the native setup at once. Android and the
   demonstration: the web sheet. `ligar`: the seller asked to turn the Focus on (the native setup opens
   with "Ligar junto com o DEFCON" already on). The DEFCON mirror (useFocoDefcon) starts the blocking
   by itself once the Focus is on and ready: nothing here touches the timer, the goal or the sales. */
import { useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";
import { precisaApresentacao } from "../lib/regras";
import { definirFocoLigado, focoLigado } from "../lib/sessao";

export function useConfigurarFoco(conta: string | null) {
  const e = useEstadoFoco().data;
  const acao = useAcaoFoco();
  const [webAberta, setWebAberta] = useState(false);
  const [apresentar, setApresentar] = useState(false);
  const [, refazer] = useState(0);
  const nativo = Capacitor.getPlatform() === "ios" && !e?.demo;

  const configurarNativo = (ligar: boolean) => {
    if (!conta) return;
    acao.mutate({ tipo: "configurar", ligado: ligar || focoLigado(conta) }, {
      onSuccess: (r) => {
        const l = (r as { ligado?: boolean }).ligado;
        if (typeof l === "boolean") { definirFocoLigado(conta, l); refazer((n) => n + 1); }
      },
    });
  };
  const abrir = (ligar = false) => {
    if (!conta) return;
    if (!nativo) { if (ligar) definirFocoLigado(conta, true); setWebAberta(true); return; }
    if (precisaApresentacao(e)) { setApresentar(true); return; }
    configurarNativo(ligar);
  };
  /** the onboarding's "Ativar": Apple's permission, then the setup (with the Focus switched on) */
  const ativar = () => acao.mutate({ tipo: "autorizar" }, { onSettled: () => { setApresentar(false); configurarNativo(true); } });

  return { e, nativo, ocupado: acao.isPending, abrir, ativar, webAberta, fecharWeb: () => setWebAberta(false), apresentar, fecharApresentacao: () => setApresentar(false) };
}
