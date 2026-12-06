const {app,BrowserWindow,Menu,shell,session,nativeImage,ipcMain}=require("electron");
const {autoUpdater}=require("electron-updater");
app.setAppUserModelId("com.studyon.app");
const http=require("http"),fs=require("fs"),path=require("path");
const MIME={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".ico":"image/x-icon",".webmanifest":"application/manifest+json"};
const PORT=47321;let url="";
// 로그인(Firebase)은 file:// 에서 동작하지 않아서, 앱 안에서 localhost 서버로 화면을 띄워요.
function serve(){
 return new Promise(res=>{
  const srv=http.createServer((req,r)=>{
   let f=decodeURIComponent(req.url.split("?")[0]);if(f==="/")f="/index.html";
   const p=path.join(__dirname,path.normalize(f));
   if(!p.startsWith(__dirname)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);r.end();return}
   r.writeHead(200,{"Content-Type":MIME[path.extname(p)]||"application/octet-stream"});fs.createReadStream(p).pipe(r);
  });
  const ok=()=>{url="http://localhost:"+srv.address().port+"/";res()};
  srv.once("error",()=>srv.listen(0,"127.0.0.1",ok));
  srv.listen(PORT,"127.0.0.1",ok);
 });
}
function create(){
 const ua=session.defaultSession.getUserAgent().replace(/\sElectron\/\S+/,"").replace(/\sstudyflow\/\S+/i,"");
 session.defaultSession.setUserAgent(ua);
 const w=new BrowserWindow({width:1280,height:820,minWidth:900,minHeight:600,title:"StudyOn",backgroundColor:"#f5f7fb",icon:nativeImage.createFromPath(path.join(__dirname,"icon-512.png")),webPreferences:{contextIsolation:true,autoplayPolicy:"no-user-gesture-required",preload:path.join(__dirname,"preload.js")}});
 Menu.setApplicationMenu(null);w.loadURL(url);
 w.webContents.on("before-input-event",(e,i)=>{if(i.type==="keyDown"&&i.key==="F11"){e.preventDefault();w.setFullScreen(!w.isFullScreen())}});
 w.webContents.setWindowOpenHandler(({url:u})=>{
  if(/accounts\.google\.com|firebaseapp\.com|googleapis\.com/.test(u))return{action:"allow",overrideBrowserWindowOptions:{width:520,height:700,autoHideMenuBar:true,parent:w}};
  shell.openExternal(u);return{action:"deny"};
 });
}

// ===== 자동 업데이트 (GitHub Releases) =====
const send=(c,d)=>BrowserWindow.getAllWindows().forEach(w=>w.webContents.send(c,d));
autoUpdater.autoDownload=true;autoUpdater.autoInstallOnAppQuit=true;
autoUpdater.on("update-available",i=>send("upd",{s:"downloading",v:i.version}));
autoUpdater.on("download-progress",p=>send("upd",{s:"progress",p:Math.round(p.percent)}));
autoUpdater.on("update-downloaded",i=>send("upd",{s:"ready",v:i.version}));
autoUpdater.on("checking-for-update",()=>send("upd",{s:"checking"}));
autoUpdater.on("update-not-available",()=>send("upd",{s:"none"}));
autoUpdater.on("error",e=>{const t=String((e&&e.message)||e);send("upd",{s:"error",m:/404|Not Found|latest version|Cannot find/i.test(t)?"저장소가 공개(Public)인지, 릴리스가 있는지 확인해 주세요":t.slice(0,80)})});
const checkUpd=()=>{if(app.isPackaged)autoUpdater.checkForUpdates().catch(()=>{})};
ipcMain.on("fs-toggle",(e,on)=>{const w=BrowserWindow.fromWebContents(e.sender);if(w)w.setFullScreen(typeof on==="boolean"?on:!w.isFullScreen())});
ipcMain.on("upd-check",checkUpd);ipcMain.on("upd-install",()=>autoUpdater.quitAndInstall());
ipcMain.handle("app-info",()=>({v:app.getVersion()}));
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on("second-instance",()=>{const w=BrowserWindow.getAllWindows()[0];if(w){if(w.isMinimized())w.restore();w.focus()}});
 app.whenReady().then(async()=>{await serve();create();checkUpd();setInterval(checkUpd,6*3600*1000);app.on("activate",()=>{if(!BrowserWindow.getAllWindows().length)create()})});
 app.on("window-all-closed",()=>{if(process.platform!=="darwin")app.quit()});
}
