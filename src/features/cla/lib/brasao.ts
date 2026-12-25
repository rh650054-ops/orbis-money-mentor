/* The crest as an SVG string. Every part comes from a fixed list (unknown value = the default), so nothing
   a person typed ever becomes markup; the clan name goes in aria-label by React, not here. */
import { CAMPO, CAMPOS, contorno, CORES, EMBLEMAS, FORMAS, MOLDES, ORNAMENTOS } from "./brasao-arte";
import type { Brasao } from "../types";

export const SIMBOLOS = Object.keys(EMBLEMAS);
export const LISTA_CORES = Object.keys(CORES);
export const LISTA_CAMPOS = Object.keys(CAMPOS);
export const BRASAO_INICIAL: Brasao = { forma: 0, simb: "aguia", cor: "verde", campo: "metade" };

const COROA = (id: string) => `<g transform="translate(50 1)"><path d="M-27-11H27L20 11H-20Z" fill="url(#${id}g)" stroke="#2A1700" stroke-width="2.6" stroke-linejoin="round"/><circle cx="-13" r="5.5" fill="#EE4156" stroke="#2A1700" stroke-width="2"/><circle r="5.5" fill="#FFC93C" stroke="#2A1700" stroke-width="2"/><circle cx="13" r="5.5" fill="#4BEA9A" stroke="#2A1700" stroke-width="2"/></g>`;

export interface Desenho { viewBox: string; proporcao: number; miolo: string }

/** `id` must be unique on the page (gradients and clip). `nivel` 1..4 = the frame with 0, 4, 8, 12 kept weeks. */
export function desenharBrasao(b: Brasao, id: string, nivel = 1): Desenho {
  const forma = FORMAS[b.forma] ?? FORMAS[0]!;
  const molde = MOLDES[b.forma] ?? MOLDES[0]!;
  const [a, z] = CORES[b.cor] ?? CORES.verde!;
  const [, silhueta, detalhes] = EMBLEMAS[b.simb] ?? EMBLEMAS.aguia!;
  const campo = CAMPO[b.campo] ?? CAMPO.metade!;
  const grande = nivel > 1;
  const miolo = `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF0B0"/><stop offset=".45" stop-color="#F9BE22"/><stop offset="1" stop-color="#B26F00"/></linearGradient>`
    + `<radialGradient id="${id}l" cx=".5" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></radialGradient>`
    + `<clipPath id="${id}c"><path d="M${molde.c}Z"/></clipPath></defs>${nivel > 2 ? ORNAMENTOS[2] : ""}${molde.m}`
    + `<g clip-path="url(#${id}c)"><path d="M-9-9H120V130H-9Z" fill="${a}"/><g fill="${z}">${campo}</g><path d="M-9-9H120V130H-9Z" fill="url(#${id}l)"/><path d="M${molde.c}Z" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="6" transform="translate(0 2)"/></g>`
    + `<g transform="translate(${forma[2][0]} ${forma[2][1]}) scale(${forma[3]}) translate(-32 -32)">${contorno(silhueta)}${silhueta}${detalhes}</g>${nivel === 2 || nivel > 3 ? ORNAMENTOS[1] : ""}${nivel > 3 ? COROA(id) : ""}`;
  return { viewBox: grande ? "-24 -14 148 134" : "-7 -4 114 122", proporcao: grande ? 134 / 148 : 122 / 114, miolo };
}

/** Only the emblem, for the picker. */
export const desenharEmblema = (simb: string) => {
  const [nome, silhueta, detalhes] = EMBLEMAS[simb] ?? EMBLEMAS.aguia!;
  return { nome, miolo: contorno(silhueta) + silhueta + detalhes };
};

export function sortearBrasao(sorte: () => number = Math.random): Brasao {
  const um = <T,>(l: T[]) => l[Math.floor(sorte() * l.length)]!;
  return { forma: Math.floor(sorte() * FORMAS.length), simb: um(SIMBOLOS), cor: um(LISTA_CORES), campo: um(LISTA_CAMPOS) };
}
