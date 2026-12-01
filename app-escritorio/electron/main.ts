/**
 * Proceso principal de Electron. No lo arranca `npm run dev`.
 * Cuando se empaquete, este archivo se compila junto a preload.js
 * y abre la misma interfaz (servidor de Vite en desarrollo, dist-web en producción).
 */
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';

const PROJECT_FILTER = [{ name: 'Proyecto VISIONYX', extensions: ['vxproj'] }];
const PDF_FILTER = [{ name: 'Plano PDF', extensions: ['pdf'] }];

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0c0f14',
    title: 'VISIONYX Escritorio',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  if (!app.isPackaged) void win.loadURL('http://127.0.0.1:5173');
  else void win.loadFile(path.join(__dirname, '../dist-web/index.html'));
}

function registerIpc(): void {
  ipcMain.handle('vx:pick-pdf', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Importar plano PDF',
      filters: PDF_FILTER,
      properties: ['openFile'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const data = await fs.readFile(filePath);
    return { name: path.basename(filePath), path: filePath, data: new Uint8Array(data) };
  });

  ipcMain.handle('vx:pick-project', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Abrir proyecto',
      filters: PROJECT_FILTER,
      properties: ['openFile'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const text = await fs.readFile(filePath, 'utf8');
    return { name: path.basename(filePath), path: filePath, text };
  });

  ipcMain.handle('vx:save-project', async (_event, suggestedName: string, json: string, currentPath: string | null) => {
    const result = await dialog.showSaveDialog({
      title: 'Guardar proyecto',
      defaultPath: currentPath || suggestedName,
      filters: PROJECT_FILTER,
    });
    if (result.canceled || !result.filePath) return null;
    const filePath = result.filePath.endsWith('.vxproj') ? result.filePath : `${result.filePath}.vxproj`;
    await fs.writeFile(filePath, json, 'utf8');
    return { name: path.basename(filePath), path: filePath };
  });

  ipcMain.handle('vx:read-file', async (_event, filePath: string) => {
    if (typeof filePath !== 'string' || !filePath.toLowerCase().endsWith('.pdf')) return null;
    try {
      const data = await fs.readFile(filePath);
      return new Uint8Array(data);
    } catch {
      return null;
    }
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
