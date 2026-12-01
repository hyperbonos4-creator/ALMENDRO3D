/**
 * Puente de Electron. Expone `window.vx` con el mismo contrato que
 * `src/platform/types.ts`. En el navegador esa API no existe y se usa
 * el adaptador de archivos del propio navegador.
 */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('vx', {
  pickPdf: () => ipcRenderer.invoke('vx:pick-pdf'),
  pickProject: () => ipcRenderer.invoke('vx:pick-project'),
  saveProject: (suggestedName: string, json: string, currentPath: string | null) =>
    ipcRenderer.invoke('vx:save-project', suggestedName, json, currentPath),
  readFile: (filePath: string) => ipcRenderer.invoke('vx:read-file', filePath),
});
