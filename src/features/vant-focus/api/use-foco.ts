/* VANT Focus state through React Query: the native side is the source of truth, read on open,
   every 30 s while blocking and when the app comes back to the front. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys } from "@/shared/api";
import { vantFocus, type EstadoFoco } from "./ponte";

export const vantFocusKeys = createQueryKeys("vant-focus");
const chaveEstado = [...vantFocusKeys.all, "estado"] as const;

export function useEstadoFoco() {
  return useQuery({
    queryKey: chaveEstado,
    queryFn: () => vantFocus.estado(),
    staleTime: 10_000,
    refetchOnWindowFocus: true,  // back from iOS Settings / the picker / a blocked app
    refetchInterval: (q) => ((q.state.data as EstadoFoco | undefined)?.ativo ? 30_000 : false),
  });
}

type Acao =
  | { tipo: "autorizar" } | { tipo: "escolherApps" } | { tipo: "definirApps"; pacotes: string[] }
  | { tipo: "iniciar" } | { tipo: "liberar"; minutos: number; soApp?: boolean } | { tipo: "rebloquear" } | { tipo: "encerrar"; motivo: "fim" | "emergencia" }
  | { tipo: "configurar"; ligado: boolean } | { tipo: "escolherUm" };

export function useAcaoFoco() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: Acao): Promise<EstadoFoco> => {
      switch (a.tipo) {
        case "autorizar": return vantFocus.autorizar();
        case "escolherApps": return vantFocus.escolherApps();
        case "definirApps": return vantFocus.definirApps(a.pacotes);
        case "iniciar": return vantFocus.iniciar();
        case "liberar": return vantFocus.liberar(a.minutos, a.soApp ?? true);
        case "configurar": return vantFocus.configurar(a.ligado);
        case "escolherUm": return vantFocus.escolherUm();
        case "rebloquear": return vantFocus.rebloquear();
        case "encerrar": return vantFocus.encerrar(a.motivo);
      }
    },
    onSuccess: (e) => { if (e.disponivel) qc.setQueryData(chaveEstado, e); else void qc.invalidateQueries({ queryKey: chaveEstado }); },
  });
}
