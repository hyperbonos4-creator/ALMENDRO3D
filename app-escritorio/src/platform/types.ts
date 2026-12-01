export interface PickedPdf {
  name: string;
  path: string | null;
  data: Uint8Array;
}

export interface PickedProject {
  name: string;
  path: string | null;
  text: string;
}

export interface SavedProject {
  name: string;
  path: string | null;
}

/** Contrato compartido por el navegador y por electron/preload.ts. */
export interface VxBridge {
  pickPdf(): Promise<PickedPdf | null>;
  pickProject(): Promise<PickedProject | null>;
  saveProject(suggestedName: string, json: string, currentPath: string | null): Promise<SavedProject | null>;
  readFile(filePath: string): Promise<Uint8Array | null>;
}
