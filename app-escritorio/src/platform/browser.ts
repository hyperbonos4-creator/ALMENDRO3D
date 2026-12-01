import type { PickedPdf, PickedProject, SavedProject, VxBridge } from './types';

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    document.body.appendChild(input);
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    window.addEventListener('focus', () => setTimeout(() => finish(null), 700), { once: true });
    input.click();
  });
}

function download(name: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const browserBridge: VxBridge = {
  async pickPdf(): Promise<PickedPdf | null> {
    const file = await pickFile('.pdf,application/pdf');
    if (!file) return null;
    return { name: file.name, path: null, data: new Uint8Array(await file.arrayBuffer()) };
  },
  async pickProject(): Promise<PickedProject | null> {
    const file = await pickFile('.vxproj,application/json');
    if (!file) return null;
    return { name: file.name, path: null, text: await file.text() };
  },
  async saveProject(suggestedName: string, json: string, currentPath: string | null): Promise<SavedProject | null> {
    void currentPath;
    download(suggestedName, json);
    return { name: suggestedName, path: null };
  },
  async readFile(filePath: string): Promise<Uint8Array | null> {
    void filePath;
    return null;
  },
};

export function platform(): VxBridge {
  return window.vx ?? browserBridge;
}
