import { contextBridge } from 'electron';

// Diisi IPC di task berikutnya.
contextBridge.exposeInMainWorld('api', {});
