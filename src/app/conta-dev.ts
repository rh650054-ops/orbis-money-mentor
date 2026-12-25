/* VANT Dev: the only account allowed in the test build (see guarda-conta-dev.tsx). Pure. */
export const SOMENTE = (import.meta.env.VITE_SOMENTE_CONTA as string | undefined)?.trim() || null;

export function contaPermitida(id: string | null | undefined, somente: string | null = SOMENTE): boolean {
  return !somente || !id || id === somente;
}
