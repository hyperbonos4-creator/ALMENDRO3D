export interface PdfPoint {
  x: number;
  y: number;
}

export interface PlanPlacement {
  pageWidthPt: number;
  pageHeightPt: number;
  metersPerPoint: number;
  originX: number;
  originZ: number;
  /** Grados. Es la rotación Y del plano (sentido de Three.js). */
  rotationDeg: number;
  elevation: number;
}

/** Ancho de hoja mientras no hay escala calibrada. */
export const PROVISIONAL_WIDTH_M = 24;

export function provisionalMetersPerPoint(pageWidthPt: number): number {
  if (!(pageWidthPt > 0)) return 0.01;
  return PROVISIONAL_WIDTH_M / pageWidthPt;
}

export function pdfToWorld(plan: PlanPlacement, pdf: PdfPoint): { x: number; y: number; z: number } {
  const w = plan.pageWidthPt * plan.metersPerPoint;
  const h = plan.pageHeightPt * plan.metersPerPoint;
  const lx = (pdf.x / plan.pageWidthPt - 0.5) * w;
  const lz = -((pdf.y / plan.pageHeightPt - 0.5) * h);
  const rad = (plan.rotationDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: plan.originX + lx * c + lz * s,
    y: plan.elevation,
    z: plan.originZ - lx * s + lz * c,
  };
}

export function worldToPdf(plan: PlanPlacement, world: { x: number; z: number }): PdfPoint {
  const w = plan.pageWidthPt * plan.metersPerPoint;
  const h = plan.pageHeightPt * plan.metersPerPoint;
  const dx = world.x - plan.originX;
  const dz = world.z - plan.originZ;
  const rad = (plan.rotationDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const originalY = -lz;
  return {
    x: (lx / w + 0.5) * plan.pageWidthPt,
    y: (originalY / h + 0.5) * plan.pageHeightPt,
  };
}

export function calibrateScale(a: PdfPoint, b: PdfPoint, distanceM: number): number {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d < 1e-3) throw new Error('Los dos puntos están demasiado juntos.');
  if (!(distanceM > 0) || !Number.isFinite(distanceM)) throw new Error('La distancia debe ser mayor que cero.');
  return distanceM / d;
}

/** Mantiene fijo en el mundo el punto medio del segmento al cambiar la escala. */
export function recenterAfterScale(
  plan: PlanPlacement,
  a: PdfPoint,
  b: PdfPoint,
  newMetersPerPoint: number,
): { originX: number; originZ: number } {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const before = pdfToWorld(plan, mid);
  const after = pdfToWorld({ ...plan, metersPerPoint: newMetersPerPoint }, mid);
  return {
    originX: plan.originX + (before.x - after.x),
    originZ: plan.originZ + (before.z - after.z),
  };
}
