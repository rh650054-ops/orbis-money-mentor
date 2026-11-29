package app.vant.vendas.focus;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The block screen over a chosen app. PROVISIONAL look and words: the final design comes with
 *  Rick's specification. "Pedir acesso" opens the VANT, where the unlock flow runs. */
public class BloqueioActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setPadding(64, 64, 64, 64);
        l.setBackgroundColor(Color.rgb(10, 10, 13));
        TextView t = new TextView(this); t.setText("Foco no DEFCON"); t.setTextColor(Color.WHITE); t.setTextSize(26); t.setGravity(Gravity.CENTER);
        TextView s = new TextView(this); s.setText("Este app está bloqueado enquanto você vende."); s.setTextColor(Color.rgb(184, 184, 184)); s.setTextSize(16); s.setGravity(Gravity.CENTER); s.setPadding(0, 24, 0, 48);
        Button voltar = new Button(this); voltar.setText("Voltar a vender");
        voltar.setOnClickListener(v -> abrirVant(false));
        Button pedir = new Button(this); pedir.setText("Pedir acesso no VANT");
        pedir.setOnClickListener(v -> abrirVant(true));
        l.addView(t); l.addView(s); l.addView(voltar); l.addView(pedir);
        setContentView(l);
    }

    private void abrirVant(boolean pedido) {
        if (pedido) {
            FocoArmazem.pedidoAcesso(this, System.currentTimeMillis());
            FocoArmazem.pedidoPacote(this, getIntent().getStringExtra("pacote"));
        }
        Intent i = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (i != null) { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); }
        finish();
    }

    @Override public void onBackPressed() { abrirVant(false); }
}
