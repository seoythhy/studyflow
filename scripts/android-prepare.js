// `npx cap add android` 로 만들어진 android/ 폴더에 StudyOn 설정을 덧입혀요.
//  - 버전(versionName / versionCode)
//  - 아이콘, 테마, 네이티브 플러그인(MainActivity, StudyOnPlugin)
//  - 앱 안 업데이트 설치 권한
//  - 릴리스 빌드 lint 검사 끄기(경고 때문에 빌드가 멈추지 않게)
// 환경변수: APP_VERSION (예: 1.2.31), APP_VERSION_CODE (예: 31)
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const app = path.join(root, "android", "app");
const main = path.join(app, "src", "main");
const fail = m => { console.error("✗ " + m); process.exit(1); };

if (!fs.existsSync(app)) fail("android/app 폴더가 없어요. 먼저 npx cap add android 를 실행하세요.");
const V = process.env.APP_VERSION || require(path.join(root, "package.json")).version;
const CODE = parseInt(process.env.APP_VERSION_CODE || "1", 10);
if (!/^\d+\.\d+\.\d+$/.test(V) || !(CODE > 0)) fail("버전 값이 올바르지 않아요: " + V + " / " + CODE);

// 1) 버전
const gp = path.join(app, "build.gradle");
let g = fs.readFileSync(gp, "utf8");
if (!/versionCode\s+\d+/.test(g) || !/versionName\s+"[^"]*"/.test(g)) fail("build.gradle 에서 versionCode/versionName 을 못 찾았어요.");
g = g.replace(/versionCode\s+\d+/, "versionCode " + CODE).replace(/versionName\s+"[^"]*"/, 'versionName "' + V + '"');
if (!g.includes("studyon-lint")) {
  g += '\n// studyon-lint\nandroid {\n    lint {\n        checkReleaseBuilds false\n        abortOnError false\n    }\n}\n';
}
fs.writeFileSync(gp, g);

// 2) 오버레이 복사 (java, res)
const copy = (from, to) => {
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) { fs.mkdirSync(b, { recursive: true }); copy(a, b); }
    else { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); }
  }
};
copy(path.join(root, "android-overlay"), main);

// 3) 매니페스트: 앱 안에서 APK 설치 요청 권한
const mp = path.join(main, "AndroidManifest.xml");
let m = fs.readFileSync(mp, "utf8");
const perm = '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />';
if (!m.includes("REQUEST_INSTALL_PACKAGES")) {
  if (!m.includes("</manifest>")) fail("AndroidManifest.xml 형식이 예상과 달라요.");
  m = m.replace("</manifest>", "    " + perm + "\n</manifest>");
}
if (!m.includes(".fileprovider")) fail("매니페스트에 FileProvider 가 없어요. (Capacitor 템플릿이 바뀐 것 같아요)");
fs.writeFileSync(mp, m);

console.log("✓ android 설정 완료 — v" + V + " (versionCode " + CODE + ")");

// 4) 구글 로그인 플러그인 요구사항 (minSdk 23, Google 의존성 포함)
const vp = path.join(root, "android", "variables.gradle");
if (fs.existsSync(vp)) {
  let v = fs.readFileSync(vp, "utf8");
  v = v.replace(/minSdkVersion\s*=\s*\d+/, "minSdkVersion = 23");
  if (!v.includes("rgcfaIncludeGoogle")) v = v.replace(/ext\s*\{/, "ext {\n    rgcfaIncludeGoogle = true");
  fs.writeFileSync(vp, v);
  console.log("✓ variables.gradle 수정 (minSdk 23, 구글 로그인)");
}
