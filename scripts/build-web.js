// 안드로이드 앱에 넣을 웹 파일을 www/ 폴더로 모아요.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const out = path.join(root, "www");
const files = ["index.html", "firebase-config.js", "android-bridge.js", "terms.html",
  "manifest.webmanifest", "sw.js", "logo.svg", "icon-192.png", "icon-512.png"];
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of files) {
  const src = path.join(root, f);
  if (!fs.existsSync(src)) throw new Error("파일이 없어요: " + f);
  fs.copyFileSync(src, path.join(out, f));
}
console.log("www/ 준비 완료 (" + files.length + "개)");
