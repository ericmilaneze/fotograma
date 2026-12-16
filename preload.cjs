const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('fotograma',{
 initial:()=>ipcRenderer.invoke('initial'),
 save:(name,bytes)=>ipcRenderer.invoke('save',name,bytes),
 dirty:value=>ipcRenderer.send('dirty',value)
});
