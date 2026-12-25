package app.vant.vendas.focus;

import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONException;

/** VANT Focus bridge (Android base, 29/11/2026), same JS name and primitives as the iPhone.
 *  Android has no system shield: a foreground service watches the front app (usage access) and
 *  covers a chosen one with BloqueioActivity (display over other apps). Apps are chosen by package
 *  (listarApps / definirApps); the picker screen comes with the specification. */
@CapacitorPlugin(name = "VantFocus")
public class VantFocusPlugin extends Plugin {

    private boolean usoLiberado(Context c) {
        AppOpsManager ops = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
        if (ops == null) return false;
        int m = Build.VERSION.SDK_INT >= 29
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName())
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName());
        return m == AppOpsManager.MODE_ALLOWED;
    }

    private boolean sobreposicaoLiberada(Context c) { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c); }

    private JSObject retrato() {
        Context c = getContext();
        FocoArmazem.deveBloquear(c, System.currentTimeMillis());
        JSObject r = new JSObject();
        r.put("disponivel", true);
        r.put("autorizacao", usoLiberado(c) && sobreposicaoLiberada(c) ? "aprovado" : "pendente");
        r.put("usoLiberado", usoLiberado(c));
        r.put("sobreposicaoLiberada", sobreposicaoLiberada(c));
        r.put("apps", FocoArmazem.pacotes(c).size());
        r.put("categorias", 0);
        r.put("sites", 0);
        r.put("ativo", FocoArmazem.ativo(c));
        if (FocoArmazem.liberadoAte(c) > 0) r.put("liberadoAte", FocoArmazem.liberadoAte(c));
        if (FocoArmazem.pedidoAcesso(c) > 0) r.put("pedidoAcesso", FocoArmazem.pedidoAcesso(c));
        r.put("pedidoUmApp", FocoArmazem.pedidoPacote(c) != null);
        r.put("liberadoUmApp", FocoArmazem.liberadoAte(c) > 0 && FocoArmazem.liberadoPacote(c) != null);
        return r;
    }

    @PluginMethod public void estado(PluginCall call) { call.resolve(retrato()); }

    /** Opens the first system setting still missing (usage access, then display over other apps). */
    @PluginMethod public void autorizar(PluginCall call) {
        Context c = getContext();
        Intent i = null;
        if (!usoLiberado(c)) i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        else if (!sobreposicaoLiberada(c)) i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + c.getPackageName()));
        if (i != null) { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(i); }
        call.resolve(retrato());
    }

    @PluginMethod public void escolherApps(PluginCall call) { call.reject("use_listarApps"); }

    /** Launchable apps (name + package), for the app's own picker. */
    @PluginMethod public void listarApps(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> lista = pm.queryIntentActivities(main, 0);
        Set<String> escolhidos = FocoArmazem.pacotes(getContext());
        Set<String> vistos = new HashSet<>();
        JSArray apps = new JSArray();
        for (ResolveInfo ri : lista) {
            String pacote = ri.activityInfo.packageName;
            if (pacote.equals(getContext().getPackageName()) || !vistos.add(pacote)) continue;
            JSObject a = new JSObject();
            a.put("pacote", pacote);
            a.put("nome", String.valueOf(ri.loadLabel(pm)));
            a.put("sistema", (ri.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0);
            a.put("escolhido", escolhidos.contains(pacote));
            apps.put(a);
        }
        JSObject r = new JSObject();
        r.put("apps", apps);
        call.resolve(r);
    }

    @PluginMethod public void definirApps(PluginCall call) {
        JSArray arr = call.getArray("pacotes");
        Set<String> s = new HashSet<>();
        try { if (arr != null) for (Object o : arr.toList()) s.add(String.valueOf(o)); } catch (JSONException e) { call.reject("pacotes_invalidos"); return; }
        s.remove(getContext().getPackageName());  // the VANT itself is never blocked
        FocoArmazem.salvarPacotes(getContext(), s);
        call.resolve(retrato());
    }

    @PluginMethod public void iniciar(PluginCall call) {
        Context c = getContext();
        FocoArmazem.ativo(c, true);
        FocoArmazem.liberadoAte(c, 0L);
        FocoServico.garantir(c);
        call.resolve(retrato());
    }

    @PluginMethod public void liberar(PluginCall call) {
        Context c = getContext();
        int minutos = call.getInt("minutos", 0);
        if (minutos < 1 || minutos > 60) { call.reject("minutos_invalidos"); return; }
        if (!FocoArmazem.ativo(c)) { call.reject("sem_sessao"); return; }
        boolean soApp = call.getBoolean("soApp", true);
        FocoArmazem.liberadoPacote(c, soApp ? FocoArmazem.pedidoPacote(c) : null);
        FocoArmazem.liberadoAte(c, System.currentTimeMillis() + minutos * 60_000L);
        FocoArmazem.pedidoAcesso(c, 0L);
        FocoArmazem.pedidoPacote(c, null);
        call.resolve(retrato());  // the service keeps running and blocks again when the time is up
    }

    @PluginMethod public void rebloquear(PluginCall call) {
        FocoArmazem.liberadoAte(getContext(), 0L);
        FocoArmazem.liberadoPacote(getContext(), null);
        call.resolve(retrato());
    }

    @PluginMethod public void encerrar(PluginCall call) {
        Context c = getContext();
        FocoArmazem.ativo(c, false);
        FocoArmazem.liberadoAte(c, 0L);
        FocoArmazem.pedidoAcesso(c, 0L);
        FocoArmazem.pedidoPacote(c, null);
        FocoArmazem.liberadoPacote(c, null);
        c.stopService(new Intent(c, FocoServico.class));
        call.resolve(retrato());
    }

    @PluginMethod public void eventos(PluginCall call) {
        JSObject r = new JSObject();
        r.put("eventos", new JSArray());
        call.resolve(r);
    }
}
