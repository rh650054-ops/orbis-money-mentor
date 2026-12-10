package app.vant.vendas;

import android.os.Bundle;
import app.vant.vendas.focus.VantFocusPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VantFocusPlugin.class);  // VANT Focus (29/11/2026): app blocker during the DEFCON
        super.onCreate(savedInstanceState);
    }
}
