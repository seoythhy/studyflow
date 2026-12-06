const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("studyon",{
 onUpdate:cb=>ipcRenderer.on("upd",(e,d)=>cb(d)),
 install:()=>ipcRenderer.send("upd-install"),
 check:()=>ipcRenderer.send("upd-check"),
 fullscreen:()=>ipcRenderer.send("fs-toggle"),
 version:()=>ipcRenderer.invoke("app-info")
});
