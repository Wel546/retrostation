// Rode depois de "npx cap add android":  npm run android:setup
// Instala o plugin nativo de apps, o modo imersivo e o filtro de launcher (HOME). Pode rodar várias vezes.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'android', 'app', 'src', 'main');
if (!fs.existsSync(root)) { console.error('Pasta android/ não encontrada. Rode antes: npx cap add android'); process.exit(1); }
const pkg = 'com.retrostation.app', dir = path.join(root, 'java', ...pkg.split('.'));
fs.mkdirSync(dir, { recursive: true });

fs.writeFileSync(path.join(dir, 'AppsPlugin.java'), `package ${pkg};

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "Apps")
public class AppsPlugin extends Plugin {

  @PluginMethod
  public void list(final PluginCall call) {
    new Thread(() -> {
      try {
        PackageManager pm = getContext().getPackageManager();
        Intent q = new Intent(Intent.ACTION_MAIN);
        q.addCategory(Intent.CATEGORY_LAUNCHER);
        String me = getContext().getPackageName();
        List<String[]> names = new ArrayList<>();
        List<ResolveInfo> rs = pm.queryIntentActivities(q, 0);
        final List<ResolveInfo> keep = new ArrayList<>();
        for (ResolveInfo r : rs) if (!r.activityInfo.packageName.equals(me)) keep.add(r);
        final java.util.Map<ResolveInfo, String> lbl = new java.util.HashMap<>();
        for (ResolveInfo r : keep) lbl.put(r, r.loadLabel(pm).toString());
        Collections.sort(keep, (a, b) -> lbl.get(a).compareToIgnoreCase(lbl.get(b)));
        JSArray arr = new JSArray();
        for (ResolveInfo r : keep) {
          JSObject o = new JSObject();
          o.put("name", lbl.get(r));
          o.put("pkg", r.activityInfo.packageName);
          o.put("icon", icon(r.loadIcon(pm)));
          arr.put(o);
        }
        JSObject res = new JSObject();
        res.put("apps", arr);
        call.resolve(res);
      } catch (Exception e) {
        call.reject(String.valueOf(e.getMessage()));
      }
    }).start();
  }

  @PluginMethod
  public void launch(PluginCall call) {
    String p = call.getString("pkg");
    Intent i = p == null ? null : getContext().getPackageManager().getLaunchIntentForPackage(p);
    if (i == null) { call.reject("App não encontrado"); return; }
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    getContext().startActivity(i);
    call.resolve();
  }

  private String icon(Drawable d) {
    int s = 96;
    Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
    d.setBounds(0, 0, s, s);
    d.draw(new Canvas(b));
    ByteArrayOutputStream o = new ByteArrayOutputStream();
    b.compress(Bitmap.CompressFormat.PNG, 100, o);
    return Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
  }
}
`);

fs.writeFileSync(path.join(dir, 'MainActivity.java'), `package ${pkg};

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(AppsPlugin.class);
    super.onCreate(savedInstanceState);
    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    if (Build.VERSION.SDK_INT >= 28) {
      WindowManager.LayoutParams lp = getWindow().getAttributes();
      lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(lp);
    }
    // Launcher: o botão voltar não fecha o app, só avisa a interface
    getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
      @Override public void handleOnBackPressed() {
        if (getBridge() != null) getBridge().eval("window.dispatchEvent(new Event('hwback'))", null);
      }
    });
    hideBars();
  }

  @Override public void onResume() { super.onResume(); hideBars(); }

  @Override public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) hideBars();
  }

  // Tela imersiva: sem barra de status e sem navegação; deslizar da borda mostra as barras por um instante
  private void hideBars() {
    WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
    c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    c.hide(WindowInsetsCompat.Type.systemBars());
  }
}
`);

const mf = path.join(root, 'AndroidManifest.xml');
let m = fs.readFileSync(mf, 'utf8');
if (!m.includes('android.intent.category.HOME')) {
  m = m.replace('</activity>', `    <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.HOME" />
                <category android:name="android.intent.category.DEFAULT" />
            </intent-filter>
        </activity>`);
}
if (!m.includes('<queries>')) {
  m = m.replace('</manifest>', `    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>
</manifest>`);
}
fs.writeFileSync(mf, m);
console.log('Pronto: AppsPlugin.java, MainActivity.java e AndroidManifest.xml configurados.');
