/** "(11) 90000 1234" */
export const formatarZap = (n: string) => (/^\d{11}$/.test(n) ? `(${n.slice(0, 2)}) ${n.slice(2, 7)} ${n.slice(7)}` : n);
