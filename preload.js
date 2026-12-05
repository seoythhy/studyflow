const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("studyon",{
 onUpdate:cb=>ipcRenderer.on("upd",(e,d)=>cb(d)),
 install:()=>ipcRenderer.send("upd-install"),
 check:()=>ipcRenderer.send("upd-check"),
 version:()=>ipcRenderer.invoke("app-info")
});
