/* Height of the open phone keyboard. On the iPhone it covers the page instead of shrinking it, so a fixed
   footer would stay behind it; where the page shrinks by itself (Android) this is 0. */
import { useEffect, useState } from "react";

export function useTeclado(): number {
  const [altura, setAltura] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const medir = () => { const h = Math.round(window.innerHeight - vv.height - vv.offsetTop); setAltura(h > 100 && vv.scale === 1 ? h : 0); };
    vv.addEventListener("resize", medir); vv.addEventListener("scroll", medir);
    return () => { vv.removeEventListener("resize", medir); vv.removeEventListener("scroll", medir); };
  }, []);
  return altura;
}
