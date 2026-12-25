/* The race: 5 cars, one lane each, my clan in the middle. Higher on the street = more sold. `parado` = the starting line. */
import { memo, useId, useMemo } from "react";
import { ALT, BEIRA, carro, FAIXA, FUNDO_RUA, LARG } from "../lib/corrida-arte";
import { alturas, faixas, janela } from "../lib/guerra";
import type { ClaGuerra } from "../types";
import { reais } from "./pecas";
import "./guerra.css";

const Desenho = memo(function Desenho({ c }: { c: ClaGuerra }) {
  const id = "car" + useId().replace(/\W/g, "");
  const { forma, simb, cor, campo } = c.brasao;
  const svg = useMemo(() => carro({ forma, simb, cor, campo }, c.nivel, c.meu, id), [forma, simb, cor, campo, c.nivel, c.meu, id]);
  return <g transform={`scale(${c.meu ? 1.04 : 0.92})`} dangerouslySetInnerHTML={{ __html: svg }} />;
}, (a, z) => JSON.stringify([a.c.brasao, a.c.nivel, a.c.meu]) === JSON.stringify([z.c.brasao, z.c.nivel, z.c.meu]));

function Placa({ y, texto }: { y: number; texto: string }) {
  return <g transform={`translate(180 ${y})`}><rect x={-80} y={-15} width={160} height={30} rx={15} fill="#0B0B0D" fillOpacity={0.9} stroke="#FFC93C" strokeWidth={1.7} /><text y={5} textAnchor="middle" fontSize={14} fontWeight={800} fill="#fff">{texto}</text></g>;
}
const quantos = (n: number, lado: string) => `${n} ${n === 1 ? "clã" : "clãs"} ${lado}`;

export function Corrida({ clas, parado = false }: { clas: ClaGuerra[]; parado?: boolean }) {
  const j = janela(clas), alto = parado ? j.map(() => 0.34) : alturas(j.map((c) => c.total)), faixa = faixas(clas, j);
  const frente = (j[0]?.posicao ?? 1) - 1, atras = clas.length - (j[j.length - 1]?.posicao ?? 0);
  const y = (t: number) => ALT - 100 - t * (ALT - 100 - (frente > 0 ? 150 : 140));
  // fixed order in the page (mine on top), so a car slides instead of jumping when the places change
  const carros = j.map((c, i) => ({ c, i, x: BEIRA + FAIXA * (faixa[i]! + 0.5), y: y(alto[i]!) })).sort((a, z) => Number(a.c.meu) - Number(z.c.meu) || a.c.cla_id.localeCompare(z.c.cla_id));
  const eu = j.find((c) => c.meu);
  const balanco = (id: string) => { const k = id.charCodeAt(id.length - 1) % 5; return { animationDuration: `${2.3 + k * 0.37}s`, animationDelay: `-${k * 0.8}s` }; };
  return (
    <div className="cla-mapa">
      <div className={`cla-rua ${parado ? "parada" : ""}`} style={{ backgroundImage: FUNDO_RUA }} />
      <svg viewBox={`0 0 ${LARG} ${ALT}`} role="img" aria-label={parado ? "Os carros na largada" : eu ? `Corrida ao vivo: seu clã está em ${eu.posicao}º, com ${reais(eu.total)}` : "Corrida ao vivo dos clãs"}>
        {parado && (
          <>
            {[0, 1].map((l) => Array.from({ length: 20 }, (_, i) => <rect key={`${l}${i}`} x={BEIRA + i * 13} y={ALT * 0.4 + l * 10} width={13} height={10} fill={(i + l) % 2 ? "#fff" : "#111"} />))}
            {j.map((c, i) => <path key={c.cla_id} d={`M${BEIRA + FAIXA * i + 6} ${y(0.34) - 34}v-16h${FAIXA - 12}v16`} fill="none" stroke="#fff" strokeWidth={3} />)}
            <g transform="translate(180 128)"><path d="M-130-6H130" stroke="#2C3038" strokeWidth={8} /><rect x={-92} y={-36} width={184} height={72} rx={22} fill="#FFC93C" stroke="#17120C" strokeWidth={4} />
              {[-56, 0, 56].map((x) => <g key={x}><circle cx={x} r={22} fill="#17120C" /><circle className="cla-aceso" cx={x} r={17.5} fill="#FF5A6E" style={{ animationDelay: `${(x + 56) / 140}s` }} /><circle cx={x - 6} cy={-7} r={4} fill="#fff" opacity={0.6} /></g>)}</g>
          </>
        )}
        {carros.map(({ c, x, y: cy }) => (
          <g key={c.cla_id} className="cla-lugar" style={{ transform: `translate(${x.toFixed(1)}px, ${cy.toFixed(1)}px)` }}>
            {!parado && <g fill="#fff"><circle className="cla-fumo" cx={-6} cy={64} r={5} /><circle className="cla-fumo" cx={6} cy={66} r={4} style={{ animationDelay: "-.35s" }} /></g>}
            <g className={parado ? undefined : "cla-carro"} style={balanco(c.cla_id)}>
              {!parado && c.total > 0 && <g key={c.total} className="cla-nitro"><path d="M-13 58-3 58-8 98ZM3 58 13 58 8 98Z" fill="#FF7A1A" /><path d="M-11 58-5 58-8 82ZM5 58 11 58 8 82Z" fill="#FFF3C4" /></g>}
              <Desenho c={c} />
            </g>
          </g>
        ))}
        {!parado && carros.map(({ c, x, y: cy }) => {
          const tx = reais(c.total), larg = Math.max(62, tx.length * 7.6 + 13);
          return (
            <g key={c.cla_id} className="cla-lugar" style={{ transform: `translate(${x.toFixed(1)}px, ${cy.toFixed(1)}px)` }}><g className="cla-carro" style={balanco(c.cla_id)}><g transform={`translate(0 ${c.meu ? -65 : -59})`}>
              <rect x={-larg / 2} y={-24} width={larg} height={35} rx={9} fill={c.meu ? "#FFC93C" : "#141418"} stroke={c.meu ? "#17120C" : "#fff"} strokeWidth={1.7} />
              <text y={-8.5} textAnchor="middle" fontSize={13.5} fontWeight={900} fill={c.meu ? "#17120C" : "#fff"}>{tx}</text>
              <text y={5} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={c.meu ? "#4a3606" : "#cfcbc2"}>{c.meu ? `VOCÊS · ${c.membros}` : `${c.membros} pessoas`}</text>
              {c.posicao === 1 && c.total > 0 && <path transform="translate(-13 -50) scale(1.08)" d="M2 5l4.5 5L12 3l5.500 7L22 5l-2.500 11h-15ZM5 18.500h14v2.600H5z" fill="#FFC93C" stroke="#17120C" strokeWidth={1.5} strokeLinejoin="round" />}
            </g></g></g>
          );
        })}
        {!parado && frente > 0 && <Placa y={22} texto={quantos(frente, "na frente")} />}
        {!parado && atras > 0 && <Placa y={ALT - 20} texto={quantos(atras, "atrás")} />}
      </svg>
    </div>
  );
}
