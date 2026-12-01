import type { PlanLayer } from '@shared/project';
import { canvasFromJpeg, placeholderCanvas, renderPdfPage, type RenderedPage } from './pdf';

const bytes = new Map<string, Uint8Array>();
const rasters = new Map<string, HTMLCanvasElement>();

function key(id: string, page: number): string {
  return `${id}:${page}`;
}

export const planAssets = {
  setBytes(id: string, data: Uint8Array): void {
    bytes.set(id, data);
    for (const stored of rasters.keys()) {
      if (stored.startsWith(`${id}:`)) rasters.delete(stored);
    }
  },
  hasBytes(id: string): boolean {
    return bytes.has(id);
  },
  getBytes(id: string): Uint8Array | null {
    return bytes.get(id) ?? null;
  },
  drop(id: string): void {
    bytes.delete(id);
    for (const stored of [...rasters.keys()]) {
      if (stored.startsWith(`${id}:`)) rasters.delete(stored);
    }
  },
  clear(): void {
    bytes.clear();
    rasters.clear();
  },
  async raster(plan: PlanLayer): Promise<HTMLCanvasElement> {
    const cached = rasters.get(key(plan.id, plan.page));
    if (cached) return cached;
    const data = bytes.get(plan.id);
    if (data) {
      const rendered: RenderedPage = await renderPdfPage(data, plan.page);
      rasters.set(key(plan.id, plan.page), rendered.canvas);
      return rendered.canvas;
    }
    if (plan.previewJpeg) {
      const canvas = await canvasFromJpeg(plan.previewJpeg);
      rasters.set(key(plan.id, plan.page), canvas);
      return canvas;
    }
    const canvas = placeholderCanvas(plan.pageWidthPt, plan.pageHeightPt, 'PDF sin vincular');
    rasters.set(key(plan.id, plan.page), canvas);
    return canvas;
  },
};
