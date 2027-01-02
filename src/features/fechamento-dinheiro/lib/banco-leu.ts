/* Did the bank really read the day? A connection that dropped, or was not read, shows zero: locking the
   Pix and the card on that zero would be wrong, so those days are typed like the ones with no bank.
   The midnight check follows the same rule (banco_reconciliar only trusts a complete reading). */
export interface Conexao { status: string | null; papel: string | null; leitura_ok_em: string | null; pausado_em: string | null }
const LIGADO = ["UPDATED", "UPDATING", "MERGING"];   // anything else (login, consent, bank down) is not reading
const diaDe = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** dia = today: read today and still connected. A past day: read after it ended. */
export function leuODia(conexoes: Conexao[], dia: string, hoje: string): boolean {
  return conexoes.some((c) => {
    if (c.papel === "pessoal" || c.status === "deleted" || !c.leitura_ok_em) return false;
    const lida = diaDe(c.leitura_ok_em);
    return dia < hoje ? lida > dia : lida >= dia && !c.pausado_em && LIGADO.includes(c.status ?? "");
  });
}
