package app.vant.vendas.focus;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;

/** VANT Focus (Android base, 29/11/2026): the state the plugin and the watcher service share.
 *  Same rule as the iPhone: block <=> session active AND no temporary access running. */
public final class FocoArmazem {
    private static final String NOME = "vant_focus";
    private FocoArmazem() {}

    private static SharedPreferences p(Context c) { return c.getSharedPreferences(NOME, Context.MODE_PRIVATE); }

    public static Set<String> pacotes(Context c) { return new HashSet<>(p(c).getStringSet("pacotes", new HashSet<>())); }
    public static void salvarPacotes(Context c, Set<String> s) { p(c).edit().putStringSet("pacotes", new HashSet<>(s)).apply(); }

    public static boolean ativo(Context c) { return p(c).getBoolean("ativo", false); }
    public static void ativo(Context c, boolean v) { p(c).edit().putBoolean("ativo", v).putLong("ativoDesde", v ? System.currentTimeMillis() : 0L).apply(); }

    /** a session never blocks longer than this, even if the app never said the DEFCON ended */
    public static final long DURACAO_MAXIMA_MS = 16L * 60 * 60 * 1000;

    /** end of the temporary access in ms, 0 = none */
    public static long liberadoAte(Context c) { return p(c).getLong("liberadoAte", 0L); }
    public static void liberadoAte(Context c, long v) { p(c).edit().putLong("liberadoAte", v).apply(); }

    public static long pedidoAcesso(Context c) { return p(c).getLong("pedidoAcesso", 0L); }
    public static void pedidoAcesso(Context c, long v) { p(c).edit().putLong("pedidoAcesso", v).apply(); }

    /** true when the chosen apps must be blocked now; an access that ended is closed here */
    public static boolean deveBloquear(Context c, long agora) {
        long desde = p(c).getLong("ativoDesde", 0L);
        if (ativo(c) && desde > 0 && agora - desde > DURACAO_MAXIMA_MS) { ativo(c, false); liberadoAte(c, 0L); }
        long ate = liberadoAte(c);
        if (ate > 0 && ate <= agora) liberadoAte(c, 0L);
        return ativo(c) && liberadoAte(c) == 0L;
    }
}
