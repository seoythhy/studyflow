const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("studyon",{
 onUpdate:cb=>ipcRenderer.on("upd",(e,d)=>cb(d)),
 install:()=>ipcRenderer.send("upd-install"),
 check:()=>ipcRenderer.send("upd-check"),
 fullscreen:on=>ipcRenderer.send("fs-toggle",on),
 version:()=>ipcRenderer.invoke("app-info")
});
