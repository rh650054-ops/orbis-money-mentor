/* Small marks kept on this phone. Without storage nothing breaks: a screen may show once more. */
const ler = (chave: string): string | null => { try { return localStorage.getItem(chave); } catch { return null; } };
const gravar = (chave: string, valor: string) => { try { localStorage.setItem(chave, valor); } catch { /* sem storage */ } };

const kVisto = (u: string, dia: string) => `vant_comeco_depois_${u}_${dia}`;
export const jaViuDepoisDoDia = (u: string, dia: string) => ler(kVisto(u, dia)) === "1";
export const marcarDepoisDoDia = (u: string, dia: string) => gravar(kVisto(u, dia), "1");

const kLugar = (u: string) => `vant_comeco_lugar_${u}`;
export const lugarGuardado = (u: string): number | null => Number(ler(kLugar(u))) || null;
export const guardarLugar = (u: string, lugar: number | null) => { if (lugar) gravar(kLugar(u), String(lugar)); };

const kAbriu = (u: string) => `vant_comeco_testou_${u}`;
export const testados = (u: string): string[] => (ler(kAbriu(u)) ?? "").split(",").filter(Boolean);
export const marcarTestado = (u: string, id: string) => gravar(kAbriu(u), Array.from(new Set([...testados(u), id])).join(","));
