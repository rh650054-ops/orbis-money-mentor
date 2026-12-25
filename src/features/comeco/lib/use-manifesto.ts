/* The preview link is private. On the iPhone the pinned icon starts with its own storage, so it must
   open with the same pass the link has; the manifest carries it. Only for the test page. */
import { useEffect } from "react";

export function useManifestoDeTeste(passe: string | null): void {
  useEffect(() => {
    if (!passe) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (link) {
      link.crossOrigin = "use-credentials";
      link.href = `/api/teste-manifesto?t=${encodeURIComponent(passe)}`;
    }
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", "VANT teste");
  }, [passe]);
}
