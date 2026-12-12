package com.studyon.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * StudyOn 안드로이드 전용 기능
 *  - getInfo      : 설치된 앱 버전
 *  - download     : 새 APK 내려받기 (progress 이벤트로 진행률 전달)
 *  - install      : 내려받은 APK 설치 화면 열기
 *  - setImmersive : 전체화면(상태바/내비게이션바 숨김)
 *  - keepAwake    : 화면 켜짐 유지 (공부 중)
 *  - setOrientation : 화면 방향 (landscape / portrait / auto)
 */
@CapacitorPlugin(name = "StudyOn")
public class StudyOnPlugin extends Plugin {

    private volatile boolean downloading = false;

    private File updateDir() {
        File d = new File(getContext().getCacheDir(), "updates");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    @Override
    public void load() {
        // 앱이 시작될 때 예전에 받아 둔 설치 파일을 정리해요 (이미 설치됐거나 오래된 파일)
        try {
            File[] fs = updateDir().listFiles();
            if (fs != null) {
                File apk = new File(updateDir(), "StudyOn.apk");
                PackageManager pm = getContext().getPackageManager();
                for (File f : fs) {
                    boolean keep = false;
                    if (f.equals(apk)) {
                        PackageInfo ai = pm.getPackageArchiveInfo(f.getAbsolutePath(), 0);
                        PackageInfo me = pm.getPackageInfo(getContext().getPackageName(), 0);
                        keep = ai != null && versionCode(ai) > versionCode(me);
                    }
                    if (!keep) //noinspection ResultOfMethodCallIgnored
                        f.delete();
                }
            }
        } catch (Exception ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private static long versionCode(PackageInfo pi) {
        return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
    }

    @PluginMethod
    public void getInfo(PluginCall call) {
        try {
            Context c = getContext();
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            JSObject o = new JSObject();
            o.put("version", pi.versionName);
            o.put("code", versionCode(pi));
            call.resolve(o);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    @PluginMethod
    public void download(final PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("잘못된 주소예요");
            return;
        }
        if (downloading) {
            call.reject("이미 내려받는 중이에요");
            return;
        }
        downloading = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                HttpURLConnection c = null;
                try {
                    File dir = updateDir();
                    File part = new File(dir, "StudyOn.apk.part");
                    File out = new File(dir, "StudyOn.apk");
                    //noinspection ResultOfMethodCallIgnored
                    out.delete();

                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    c.setInstanceFollowRedirects(true);
                    int code = c.getResponseCode();
                    if (code != 200) throw new IOException("HTTP " + code);
                    long total = c.getContentLengthLong();

                    InputStream in = c.getInputStream();
                    FileOutputStream fo = new FileOutputStream(part);
                    byte[] buf = new byte[32 * 1024];
                    long done = 0;
                    int last = -1, n;
                    while ((n = in.read(buf)) > 0) {
                        fo.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            int p = (int) (done * 100 / total);
                            if (p != last) {
                                last = p;
                                JSObject o = new JSObject();
                                o.put("percent", p);
                                notifyListeners("progress", o);
                            }
                        }
                    }
                    fo.flush();
                    fo.close();
                    in.close();
                    if (total > 0 && done != total) throw new IOException("다운로드가 중간에 끊겼어요");
                    if (!part.renameTo(out)) throw new IOException("파일 저장 실패");

                    // 안전 확인: 우리 앱(같은 패키지)의 더 높은 버전인지
                    PackageManager pm = getContext().getPackageManager();
                    PackageInfo ai = pm.getPackageArchiveInfo(out.getAbsolutePath(), 0);
                    PackageInfo me = pm.getPackageInfo(getContext().getPackageName(), 0);
                    if (ai == null || !getContext().getPackageName().equals(ai.packageName)) {
                        //noinspection ResultOfMethodCallIgnored
                        out.delete();
                        throw new IOException("올바른 설치 파일이 아니에요");
                    }
                    if (versionCode(ai) <= versionCode(me)) {
                        //noinspection ResultOfMethodCallIgnored
                        out.delete();
                        throw new IOException("새 버전이 아니에요");
                    }
                    JSObject r = new JSObject();
                    r.put("version", ai.versionName);
                    call.resolve(r);
                } catch (Exception e) {
                    call.reject(String.valueOf(e.getMessage()));
                } finally {
                    downloading = false;
                    if (c != null) c.disconnect();
                }
            }
        }).start();
    }

    @PluginMethod
    public void install(PluginCall call) {
        final Context ctx = getContext();
        File apk = new File(updateDir(), "StudyOn.apk");
        if (!apk.exists()) {
            call.reject("설치 파일이 없어요", "NO_FILE");
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            // 처음 한 번: '이 앱에서 설치 허용'을 켜야 해요
            getActivity().runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Toast.makeText(ctx, "'이 출처 허용'을 켠 뒤 돌아와서 다시 눌러 주세요", Toast.LENGTH_LONG).show();
                }
            });
            Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName()));
            s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(s);
            call.reject("설치 권한이 필요해요", "NEED_PERMISSION");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    @PluginMethod
    public void setOrientation(PluginCall call) {
        final String m = call.getString("mode", "auto");
        final Activity a = getActivity();
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                int o = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
                if ("landscape".equals(m)) o = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
                else if ("portrait".equals(m)) o = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
                a.setRequestedOrientation(o);
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void setImmersive(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        final Activity a = getActivity();
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Window w = a.getWindow();
                WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
                if (on) {
                    c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    c.hide(WindowInsetsCompat.Type.systemBars());
                } else {
                    c.show(WindowInsetsCompat.Type.systemBars());
                }
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        final Activity a = getActivity();
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
        call.resolve();
    }
}
