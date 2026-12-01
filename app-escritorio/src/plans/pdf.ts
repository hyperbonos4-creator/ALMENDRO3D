import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface RenderedPage {
  canvas: HTMLCanvasElement;
  pageCount: number;
  pageWidthPt: number;
  pageHeightPt: number;
}

export async function renderPdfPage(data: Uint8Array, pageNumber: number): Promise<RenderedPage> {
  const pdf = await pdfjs.getDocument({ data: data.slice() }).promise;
  try {
    const pageNo = Math.min(Math.max(1, pageNumber), pdf.numPages);
    const page = await pdf.getPage(pageNo);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2.4, 2000 / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('No hay lienzo para dibujar el plano.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return { canvas, pageCount: pdf.numPages, pageWidthPt: base.width, pageHeightPt: base.height };
  } finally {
    await pdf.destroy();
  }
}

export function previewJpeg(source: HTMLCanvasElement): string {
  const max = 1600;
  const scale = Math.min(1, max / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/jpeg', 0.72);
  return url.split(',')[1] ?? '';
}

export function canvasFromJpeg(base64: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('No se pudo preparar la vista previa.'));
        return;
      }
      ctx.drawImage(image, 0, 0);
      resolve(canvas);
    };
    image.onerror = () => reject(new Error('La vista previa del plano está dañada.'));
    image.src = `data:image/jpeg;base64,${base64}`;
  });
}

export function placeholderCanvas(widthPt: number, heightPt: number, label: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.max(256, Math.round(1024 * (heightPt / Math.max(widthPt, 1))));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#e7ebf0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#9aa6b4';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.font = '600 42px Segoe UI, sans-serif';
  ctx.fillStyle = '#3c4754';
  ctx.textAlign = 'center';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2);
  return canvas;
}
