import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// PWA via vite-plugin-pwa was removed: o service worker estava mantendo
// um bundle quebrado em cache nos dispositivos dos usuários (tela preta no
// app publicado). O manifest estático em public/manifest.webmanifest e o
// kill-switch em public/sw.js cuidam de instalação na home e limpeza dos
// dispositivos que ainda tinham o SW antigo.
// iPhone build (App Store rejection 2.5.19, 09/12/2026): `npm run build:ios` (vite build --mode ios)
// swaps the web-only modules (X1, Competições, VANT Indica) for empty stand-ins, so their code is not
// compiled into the iOS binary at all; scripts/pacote-ios.mjs then removes the team sites copied from
// public/ and proves the package is clean.
export default defineConfig(({ mode }) => {
  const IOS = mode === "ios";
  return {
    base: '/',
    define: { "import.meta.env.VITE_ALVO": JSON.stringify(IOS ? "ios" : "") },
    build: {
      outDir: 'dist',
    },
    server: {
      host: "::",
      port: 8080,
    },
    plugins: [react()],
    resolve: {
      alias: [
        ...(IOS ? [{ find: /^@\/app\/so-web$/, replacement: path.resolve(__dirname, "./src/app/so-web/index.ios.ts") }] : []),
        { find: "@/integrations/supabase/client", replacement: path.resolve(__dirname, "./src/teste-foco/supabase.ts") },
        { find: "@/components/conectar/banco-pix", replacement: path.resolve(__dirname, "./src/teste-foco/pix.ts") },
        { find: "@/app/so-web", replacement: path.resolve(__dirname, "./src/teste-foco/so-web.ts") },
        { find: "@", replacement: path.resolve(__dirname, "./src") },
      ],
    },
  };
});
