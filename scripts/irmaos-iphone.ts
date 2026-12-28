/* iPhone build only (App Store 2.5.19, 28/12/2026). When a module has a `.ios.ts` or `.ios.tsx` file next
 * to it, the iPhone build compiles that file INSTEAD of the module: the original is never read, so nothing
 * of it can be in the package. The site and Android do not use this plugin and never see the `.ios` files.
 * A `.ios` file may still import from its own original: only what it names is compiled. */
import { existsSync } from "node:fs";
import type { Plugin } from "vite";

export function arquivoDoIphone(arquivo: string, quemImporta?: string): string {
  const m = /^(.*)\.(tsx?)$/.exec(arquivo);
  if (!m || m[1]!.endsWith(".ios")) return arquivo;
  for (const fim of [".ios.ts", ".ios.tsx"]) {
    const irmao = m[1]! + fim;
    if (existsSync(irmao)) return quemImporta === irmao ? arquivo : irmao;
  }
  return arquivo;
}

export function irmaosDoIphone(src: string): Plugin {
  return {
    name: "vant-irmaos-do-iphone",
    enforce: "pre",
    async resolveId(id, quemImporta, opcoes) {
      const r = await this.resolve(id, quemImporta, { ...opcoes, skipSelf: true });
      if (!r || r.external) return r;
      const [arquivo = "", resto] = r.id.split("?");
      if (!arquivo.startsWith(src) || resto !== undefined) return r;
      const certo = arquivoDoIphone(arquivo, quemImporta?.split("?")[0]);
      return certo === arquivo ? r : { ...r, id: certo };
    },
  };
}

/* Two screens have a file name that says something else: "Rewards" is Patentes (ranks from the seller's own
 * recorded sales) and "DefconChallenge" is the Foco (the sales timer). In the iPhone package they are named
 * after the screen the person sees. */
const NOME_DA_TELA: Record<string, string> = { Rewards: "Patentes", DefconChallenge: "Foco" };
export const nomesDoIphone = (chunk: { name: string }): string => `assets/${NOME_DA_TELA[chunk.name] ?? "[name]"}-[hash].js`;
