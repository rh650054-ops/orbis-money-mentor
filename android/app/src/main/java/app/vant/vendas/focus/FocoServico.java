package app.vant.vendas.focus;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import java.util.Set;

/** While a focus session is on: watches which app comes to the front (usage access) and covers a
 *  chosen one with the block screen. Stops by itself when the session ends. */
public class FocoServico extends Service {
    private static final String CANAL = "vant_focus";
    private static final long INTERVALO_MS = 800L;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String ultimoPacote = null;
    private long ultimaLeitura = 0L;

    public static void garantir(Context c) {
        Intent i = new Intent(c, FocoServico.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }

    @Override public void onCreate() {
        super.onCreate();
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null) nm.createNotificationChannel(new NotificationChannel(CANAL, "VANT Focus", NotificationManager.IMPORTANCE_LOW));
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
        Notification n = b.setContentTitle("VANT Focus ligado").setContentText("Seus apps escolhidos estão bloqueados durante o DEFCON.")
            .setSmallIcon(android.R.drawable.ic_lock_idle_lock).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(7101, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(7101, n);
        ultimaLeitura = System.currentTimeMillis() - 5000L;
        handler.post(vigiar);
    }

    private final Runnable vigiar = new Runnable() {
        @Override public void run() {
            long agora = System.currentTimeMillis();
            if (!FocoArmazem.ativo(FocoServico.this)) { stopSelf(); return; }
            String frente = pacoteNaFrente(agora);
            if (frente != null) ultimoPacote = frente;
            Set<String> escolhidos = FocoArmazem.pacotes(FocoServico.this);
            if (ultimoPacote != null && !ultimoPacote.equals(getPackageName()) && escolhidos.contains(ultimoPacote)
                    && FocoArmazem.deveBloquear(FocoServico.this, agora, ultimoPacote)) {
                Intent i = new Intent(FocoServico.this, BloqueioActivity.class);
                i.putExtra("pacote", ultimoPacote);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION);
                startActivity(i);  // needs "display over other apps" from the background (Android 10+)
                ultimoPacote = getPackageName();
            }
            handler.postDelayed(this, INTERVALO_MS);
        }
    };

    private String pacoteNaFrente(long agora) {
        UsageStatsManager u = (UsageStatsManager) getSystemService(USAGE_STATS_SERVICE);
        if (u == null) return null;
        UsageEvents ev = u.queryEvents(ultimaLeitura, agora);
        ultimaLeitura = agora;
        UsageEvents.Event e = new UsageEvents.Event();
        String ultimo = null;
        while (ev.hasNextEvent()) {
            ev.getNextEvent(e);
            if (e.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) ultimo = e.getPackageName();
        }
        return ultimo;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) { return START_STICKY; }
    @Override public void onDestroy() { handler.removeCallbacks(vigiar); super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return null; }
}
