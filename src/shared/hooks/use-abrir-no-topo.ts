import { useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Every new screen opens at the top. The page scroll belongs to the window, so without this a screen opened
 *  from the end of the Home (the clan row) showed up in the middle. Going back keeps where the person was. */
export function useAbrirNoTopo() {
  const { pathname, hash } = useLocation();
  const tipo = useNavigationType();
  useLayoutEffect(() => {
    if (tipo !== "POP" && !hash) window.scrollTo(0, 0);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the screen changes
}
