import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { irmaosDoIphone, nomesDoIphone } from "./scripts/irmaos-iphone";

// PWA via vite-plugin-pwa was removed: o service worker estava mantendo
// um bundle quebrado em cache nos dispositivos dos usuários (tela preta no
// app publicado). O manifest estático em public/manifest.webmanifest e o
// kill-switch em public/sw.js cuidam de instalação na home e limpeza dos
// dispositivos que ainda tinham o SW antigo.
// iPhone build (App Store rejection 2.5.19, 09/12/2026): `npm run build:ios` (vite build --mode ios)
// swaps every module that has a `.ios.ts(x)` file next to it for that file (scripts/irmaos-iphone.ts): the
// web-only code (X1, clã, Competições, VANT Indica, the site's checkout, team tools) is not compiled into
// the iOS binary at all; scripts/pacote-ios.mjs then removes the team sites copied from
// public/ and proves the package is clean.
export default defineConfig(({ mode }) => {
  const IOS = mode === "ios";
  return {
    base: '/',
    define: { "import.meta.env.VITE_ALVO": JSON.stringify(IOS ? "ios" : "") },
    build: {
      outDir: 'dist',
      ...(IOS ? { rollupOptions: { output: { chunkFileNames: nomesDoIphone } } } : {}),
    },
    server: {
      host: "::",
      port: 8080,
    },
    plugins: [...(IOS ? [irmaosDoIphone(path.resolve(__dirname, "./src"))] : []), react()],
    resolve: {
      alias: [
        { find: "@", replacement: path.resolve(__dirname, "./src") },
      ],
    },
  };
});
