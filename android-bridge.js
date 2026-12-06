/* StudyOn 안드로이드 브리지
 * 데스크톱 앱(preload.js)의 window.studyon 과 똑같은 모양으로 만들어서
 * index.html 은 그대로 두고도 업데이트/전체화면이 동작하게 해요.
 * 안드로이드 앱(Capacitor) 안에서만 켜지고, 웹/윈도우에서는 아무 일도 하지 않아요. */
(function () {
  var C = window.Capacitor;
  if (!C || typeof C.getPlatform !== "function" || C.getPlatform() !== "android") return;

  var REPO = "seoythhy/studyflow"; // package.json 의 build.publish 와 같은 저장소
  var P = (C.Plugins && C.Plugins.StudyOn) || C.registerPlugin("StudyOn");
  var FA = null; try { FA = C.registerPlugin("FirebaseAuthentication"); } catch (e) {}
  var canG = !!(C.isPluginAvailable && C.isPluginAvailable("FirebaseAuthentication"));
  var listeners = [];
  var ver = "0.0.0";
  var pending = null; // 내려받기가 끝난 새 버전 {v}
  var busy = false;
  var full = false;

  function emit(d) { listeners.forEach(function (f) { try { f(d); } catch (e) {} }); }
  function num(s) { return String(s).replace(/^v/i, "").split(".").map(function (x) { return parseInt(x, 10) || 0; }); }
  function cmp(a, b) {
    a = num(a); b = num(b);
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var d = (a[i] || 0) - (b[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  // ===== 화면 자동 업데이트(OTA) =====
  // 앱 껍데기(네이티브)를 바꿀 때만 이 숫자를 올려요. (android-overlay, 플러그인, capacitor.config.json 변경)
  var NATIVE_REV = 1;
  var CU = null; try { CU = C.registerPlugin("CapacitorUpdater"); } catch (e) {}
  var nativeVer = "0.0.0";
  if (CU) CU.notifyAppReady().catch(function () {}); // 새 화면이 정상이라고 알려줘요 (안 알리면 이전 화면으로 되돌아가요)

  function curWeb() {
    if (!CU) return Promise.resolve(nativeVer);
    return CU.current().then(function (c) {
      var v = c && c.bundle && c.bundle.version;
      return (!v || v === "builtin") ? nativeVer : v;
    }).catch(function () { return nativeVer; });
  }
  var ready = P.getInfo().then(function (i) { nativeVer = i.version || nativeVer; ver = nativeVer; return curWeb(); })
    .then(function (v) { ver = v; }).catch(function () {});
  try { P.addListener("progress", function (e) { emit({ s: "progress", p: e.percent }); }); } catch (e) {}
  try { if (CU) CU.addListener("download", function (e) { emit({ s: "progress", p: e.percent }); }); } catch (e) {}

  async function check() {
    if (busy) return;
    if (pending) { emit({ s: "ready", v: pending.v }); return; }
    busy = true;
    try {
      emit({ s: "checking" });
      await ready;
      var r = await fetch("https://api.github.com/repos/" + REPO + "/releases/latest", {
        headers: { Accept: "application/vnd.github+json" }
      });
      if (!r.ok) throw new Error(String(r.status));
      var j = await r.json();
      var v = String(j.tag_name || "").replace(/^v/i, "");
      var assets = j.assets || [], web = null;
      assets.forEach(function (x) {
        var m = /^StudyOn-web-([\d.]+)-r(\d+)\.zip$/i.exec(x.name);
        if (m && parseInt(m[2], 10) === NATIVE_REV) web = { v: m[1], url: x.browser_download_url };
      });
      if (web && CU) {
        // 화면만 바뀐 업데이트: 설치 확인 없이 조용히 받아요
        ver = await curWeb();
        if (cmp(web.v, ver) <= 0) { emit({ s: "none" }); return; }
        emit({ s: "downloading", v: web.v });
        var b = await CU.download({ url: web.url, version: web.v });
        await CU.next({ id: b.id }); // 앱을 다시 켜면 자동 적용
        pending = { v: web.v, id: b.id, ota: true };
        emit({ s: "ready", v: web.v });
        return;
      }
      // 앱 껍데기가 바뀐 업데이트: APK 설치
      var a = assets.find(function (x) { return /^StudyOn-[\d.]+\.apk$/i.test(x.name); }) ||
              assets.find(function (x) { return /\.apk$/i.test(x.name); });
      if (!a || !v || cmp(v, nativeVer) <= 0) { emit({ s: "none" }); return; }
      emit({ s: "downloading", v: v });
      await P.download({ url: a.browser_download_url });
      pending = { v: v };
      emit({ s: "ready", v: v });
    } catch (e) {
      var t = String((e && e.message) || e);
      emit({ s: "error", m: /404|403|Not Found/i.test(t) ? "저장소가 공개(Public)인지, 릴리스에 APK가 있는지 확인해 주세요" : t.slice(0, 80) });
    } finally {
      busy = false;
    }
  }

  function install() {
    if (!pending) return;
    if (pending.ota) {
      CU.set({ id: pending.id }).catch(function () { emit({ s: "ready", v: pending.v }); });
      return;
    }
    P.install().catch(function (e) {
      // 처음엔 '이 출처 허용' 설정 화면으로 보내요. 돌아오면 같은 버튼을 다시 보여줘요.
      emit({ s: "ready", v: pending.v });
    });
  }

  function setFull(on) {
    full = on;
    P.setImmersive({ on: on }).catch(function () {});
  }

  window.studyon = {
    onUpdate: function (cb) { listeners.push(cb); },
    install: install,
    check: check,
    fullscreen: function (on) { setFull(typeof on === "boolean" ? on : !full); },
    canGoogle: canG,
    googleSignIn: async function () {
      var r = await FA.signInWithGoogle({ skipNativeAuth: true });
      var t = r && r.credential && r.credential.idToken;
      if (!t) throw new Error("구글 로그인 정보를 받지 못했어요");
      return t;
    },
    version: function () { return ready.then(function () { return { v: ver }; }); }
  };

  // 실행할 때와 6시간마다 새 버전 확인 (데스크톱 앱과 같아요)
  setTimeout(check, 4000);
  setInterval(check, 6 * 3600 * 1000);

  document.addEventListener("DOMContentLoaded", function () {
    // 구글 로그인은 네이티브 플러그인이 있을 때만 보여요 (없으면 숨겨요)
    var g = document.getElementById("auGoogle");
    if (g && !canG) g.hidden = true, g.style.display = "none";

    // 공부 화면이 열려 있는 동안 화면이 꺼지지 않게
    var st = document.getElementById("study");
    if (st && window.MutationObserver) {
      var was = null;
      var sync = function () {
        var open = !st.classList.contains("hidden");
        if (open === was) return;
        was = open;
        P.keepAwake({ on: open }).catch(function () {});
        if (!open && full) setFull(false);
      };
      new MutationObserver(sync).observe(st, { attributes: true, attributeFilter: ["class"] });
      sync();
    }

    // 뒤로가기: 약관/공부 화면이 열려 있으면 닫고, 아니면 앱을 내려요(종료하지 않아요)
    var A = C.Plugins && C.Plugins.App;
    if (A && A.addListener) {
      A.addListener("backButton", function () {
        if (document.body.classList.contains("moreOpen")) { document.body.classList.remove("moreOpen"); return; }
        var tm = document.getElementById("tModal");
        var stu = document.getElementById("study");
        if (tm && !tm.hidden) { document.getElementById("tmX").click(); return; }
        if (stu && !stu.classList.contains("hidden")) { document.getElementById("sClose").click(); return; }
        if (A.minimizeApp) A.minimizeApp();
      });
    }
  });
})();
