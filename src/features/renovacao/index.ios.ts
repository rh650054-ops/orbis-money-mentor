/* The site's renewal (Pix and overdue charges) is not part of the iPhone app (28/12/2026, App Store 2.5.19).
 * The iPhone sells and renews through Apple only. Same names, no data read and nothing drawn. */
const SEM_DADOS = { data: null, isSuccess: false } as const;
export const useRenovacaoPixQuery = (_userId: string | undefined) => SEM_DADOS;
export const useRenovacaoVencidaQuery = (_userId: string | undefined, _ativo?: boolean) => SEM_DADOS;
export const AvisoRenovacaoPix = (_: { className?: string }): null => null;
export const RenovarPix = (_: { pix: unknown; titulo?: string }): null => null;
export const PixVencido = (_: { vencida: unknown; compacto?: boolean }): null => null;
