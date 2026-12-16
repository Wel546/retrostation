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

fs.writeFileSync(path.join(dir, 'FilesPlugin.java'), `package ${pkg};

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

// Acesso a pastas escolhidas pelo usuário (Storage Access Framework): jogos e saves
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {
  private static final int RW = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

  @PluginMethod
  public void pickFolder(PluginCall call) {
    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
    i.addFlags(RW | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
    startActivityForResult(call, i, "pickDone");
  }

  @ActivityCallback
  private void pickDone(PluginCall call, ActivityResult r) {
    if (call == null) return;
    if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null || r.getData().getData() == null) {
      call.reject("cancelado");
      return;
    }
    Uri u = r.getData().getData();
    try { getContext().getContentResolver().takePersistableUriPermission(u, RW); } catch (Exception e) { }
    String n = displayName(DocumentsContract.buildDocumentUriUsingTree(u, DocumentsContract.getTreeDocumentId(u)));
    JSObject o = new JSObject();
    o.put("uri", u.toString());
    o.put("name", n == null ? "Pasta" : n);
    call.resolve(o);
  }

  @PluginMethod
  public void listFolder(PluginCall call) {
    try {
      Uri tree = Uri.parse(call.getString("uri"));
      Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
      JSArray arr = new JSArray();
      try (Cursor c = getContext().getContentResolver().query(kids, new String[]{
          DocumentsContract.Document.COLUMN_DOCUMENT_ID,
          DocumentsContract.Document.COLUMN_DISPLAY_NAME,
          DocumentsContract.Document.COLUMN_MIME_TYPE}, null, null, null)) {
        while (c != null && c.moveToNext()) {
          if (DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2))) continue;
          JSObject o = new JSObject();
          o.put("name", c.getString(1));
          o.put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0)).toString());
          arr.put(o);
        }
      }
      JSObject r = new JSObject();
      r.put("files", arr);
      call.resolve(r);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  // Copia o jogo da pasta para o cache do app; a interface lê dali (rápido, sem passar pela ponte)
  @PluginMethod
  public void copyToCache(PluginCall call) {
    try {
      File dir = getContext().getCacheDir();
      File[] old = dir.listFiles();
      if (old != null) for (File f : old) if (f.getName().startsWith("rom_")) f.delete();
      String name = call.getString("name", "game").replaceAll("[^A-Za-z0-9._-]", "_");
      File out = new File(dir, "rom_" + name);
      try (InputStream in = getContext().getContentResolver().openInputStream(Uri.parse(call.getString("uri")));
           OutputStream os = new FileOutputStream(out)) {
        byte[] buf = new byte[1 << 16];
        int n;
        while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
      }
      JSObject r = new JSObject();
      r.put("path", out.getAbsolutePath());
      call.resolve(r);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  @PluginMethod
  public void readFile(PluginCall call) {
    try {
      Uri f = child(Uri.parse(call.getString("uri")), call.getString("name"));
      JSObject r = new JSObject();
      if (f == null) {
        r.put("found", false);
        call.resolve(r);
        return;
      }
      ByteArrayOutputStream bo = new ByteArrayOutputStream();
      try (InputStream in = getContext().getContentResolver().openInputStream(f)) {
        byte[] buf = new byte[1 << 16];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
      }
      r.put("found", true);
      r.put("data", Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP));
      call.resolve(r);
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  @PluginMethod
  public void writeFile(PluginCall call) {
    try {
      ContentResolver cr = getContext().getContentResolver();
      Uri tree = Uri.parse(call.getString("uri"));
      String name = call.getString("name");
      byte[] data = Base64.decode(call.getString("data"), Base64.DEFAULT);
      Uri f = child(tree, name);
      if (f == null) {
        Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        f = DocumentsContract.createDocument(cr, parent, "application/octet-stream", name);
        if (f != null) {
          // alguns provedores acrescentam ".bin" ao nome; corrige
          String got = displayName(f);
          if (got != null && !got.equals(name)) {
            Uri renamed = DocumentsContract.renameDocument(cr, f, name);
            if (renamed != null) f = renamed;
          }
        }
      }
      if (f == null) { call.reject("não consegui criar o arquivo"); return; }
      try (OutputStream os = cr.openOutputStream(f, "wt")) { os.write(data); }
      call.resolve();
    } catch (Exception e) {
      call.reject(String.valueOf(e.getMessage()));
    }
  }

  private Uri child(Uri tree, String name) {
    Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    try (Cursor c = getContext().getContentResolver().query(kids, new String[]{
        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
        DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
      while (c != null && c.moveToNext()) {
        if (name.equals(c.getString(1))) return DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0));
      }
    }
    return null;
  }

  private String displayName(Uri doc) {
    try (Cursor c = getContext().getContentResolver().query(doc, new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
      if (c != null && c.moveToFirst()) return c.getString(0);
    } catch (Exception e) { }
    return null;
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
    registerPlugin(FilesPlugin.class);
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
console.log('Pronto: AppsPlugin.java, FilesPlugin.java, MainActivity.java e AndroidManifest.xml configurados.');
