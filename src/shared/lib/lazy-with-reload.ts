import { lazy, type ComponentType } from "react";
import { avisar } from "@/shared/lib/avisar";

// Recarrega a página UMA vez se um chunk antigo sumiu após um deploy novo.
// Corrige o bug de "cliquei no menu, ficou amarelo, mas a tela não trocou"
// (a URL muda mas o componente da rota falha em carregar por causa do cache).
export function lazyWithReload<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
) {
  return lazy(() =>
    factory()
      .then((m) => {
        try {
          sessionStorage.removeItem("orbis-chunk-reload");
        } catch (e) {
          avisar.silencioso("router: limpar flag de reload", e);
        }
        return m;
      })
      .catch((err) => {
        try {
          if (sessionStorage.getItem("orbis-chunk-reload") !== "1") {
            sessionStorage.setItem("orbis-chunk-reload", "1");
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch (e) {
          avisar.silencioso("router: flag de reload de chunk", e);
        }
        throw err;
      }),
  );
}
