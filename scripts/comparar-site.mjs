/* Compares two builds of the site, ignoring only the hashes in the file names.
 * usage: node scripts/comparar-site.mjs <before> <after> */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const [, , A, B] = process.argv;
const HASH = /-[A-Za-z0-9_-]{8}(?=\.(?:js|css|png|jpg|webp|svg|woff2?)\b)/g;
const arquivos = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? arquivos(p) : [p]; });
const ler = (d) => { const m = new Map(); for (const p of arquivos(d)) { const n = relative(d, p).replace(HASH, ""); m.set(n, [...(m.get(n) ?? []), readFileSync(p, "latin1").replace(HASH, "")].sort()); } return m; };
const a = ler(A), b = ler(B), nomes = [...new Set([...a.keys(), ...b.keys()])].sort();
const mudou = nomes.filter((n) => JSON.stringify(a.get(n)) !== JSON.stringify(b.get(n)));
console.log(`files: ${a.size} before, ${b.size} after. Different: ${mudou.length}`);
for (const n of mudou) {
  const x = a.get(n)?.[0], y = b.get(n)?.[0];
  if (x === undefined || y === undefined) { console.log(`  ${n}: only ${x === undefined ? "after" : "before"}`); continue; }
  let i = 0; while (i < Math.min(x.length, y.length) && x[i] === y[i]) i++;
  let f = 0; while (f < Math.min(x.length, y.length) - i && x[x.length - 1 - f] === y[y.length - 1 - f]) f++;
  const t = (s) => Buffer.from(s.slice(Math.max(0, i - 30), Math.min(s.length - f + 30, i + 260)), "latin1").toString("utf8").replace(/\s+/g, " ");
  console.log(`  ${n}: ${x.length} -> ${y.length}, changed stretch ${x.length - f - i} -> ${y.length - f - i}\n     before: ${t(x)}\n     after:  ${t(y)}`);
}
