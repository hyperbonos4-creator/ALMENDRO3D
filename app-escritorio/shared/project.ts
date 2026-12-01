import { ALMENDRA_LEVELS } from './almendraLevels';

export const PROJECT_VERSION = 1 as const;

export interface Level {
  id: string;
  name: string;
  elevation: number;
  visible: boolean;
  color: string;
}

export interface PlanCalibration {
  a: { x: number; y: number };
  b: { x: number; y: number };
  distanceM: number;
}

export interface PlanLayer {
  id: string;
  name: string;
  levelId: string;
  visible: boolean;
  /** 0–1 */
  opacity: number;
  /** Página 1-based. */
  page: number;
  pageCount: number;
  pageWidthPt: number;
  pageHeightPt: number;
  originX: number;
  originZ: number;
  rotationDeg: number;
  /** null = escala provisional (ancho de hoja = 24 m). */
  metersPerPoint: number | null;
  calibration: PlanCalibration | null;
  pdfName: string | null;
  /** Ruta absoluta cuando la app corre en Electron. En el navegador queda null. */
  pdfPath: string | null;
  /** JPEG base64 (sin prefijo data:) para reabrir el calco sin el PDF. */
  previewJpeg: string | null;
}

export interface VxProject {
  format: 'vxproj';
  version: 1;
  name: string;
  model: 'ninguno' | 'almendra';
  levels: Level[];
  plans: PlanLayer[];
}

const PALETTE = ['#3ec6ff', '#7dcea0', '#f0d080', '#e09a6a', '#c98ad4', '#8eb6ff', '#d4b48a', '#9fd6c2'];

/** Cotas del rótulo de PL_A006, para un proyecto nuevo (asignar planos). */
const SHEET_LEVELS: { name: string; elevation: number }[] = [
  { name: 'Sótano', elevation: -2.96 },
  { name: 'Calle', elevation: 0 },
  { name: 'Piso 1', elevation: 1 },
  { name: 'Piso 2', elevation: 3.7 },
  { name: 'Piso 3', elevation: 6.4 },
  { name: 'Piso 4', elevation: 9.1 },
  { name: 'Piso 5', elevation: 11.8 },
  { name: 'Piso 6', elevation: 14.5 },
  { name: 'Cubierta', elevation: 20.3 },
];

export function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${rand}`;
}

export function createProject(name = 'Proyecto sin título'): VxProject {
  return {
    format: 'vxproj',
    version: 1,
    name,
    model: 'ninguno',
    levels: SHEET_LEVELS.map((level, i) => ({
      id: uid('nv'),
      name: level.name,
      elevation: level.elevation,
      visible: true,
      color: PALETTE[i % PALETTE.length],
    })),
    plans: [],
  };
}

export function almendraProject(): VxProject {
  return {
    format: 'vxproj',
    version: 1,
    name: 'Edificio Almendra',
    model: 'almendra',
    levels: ALMENDRA_LEVELS.map((level) => ({
      id: level.id,
      name: level.name,
      elevation: level.elevation,
      visible: true,
      color: level.color,
    })),
    plans: [],
  };
}

export function nextLevelColor(levels: Level[]): string {
  return PALETTE[levels.length % PALETTE.length];
}

export function serializeProject(project: VxProject): string {
  return JSON.stringify(project, null, 2);
}

function num(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`El campo «${label}» tiene que ser un número.`);
  }
  return value;
}

function str(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Falta «${label}».`);
  return value;
}

export function parseProject(text: string): VxProject {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es JSON válido.');
  }
  if (!raw || typeof raw !== 'object') throw new Error('El proyecto está vacío.');
  const data = raw as Record<string, unknown>;
  if (data.format !== 'vxproj') throw new Error('No es un proyecto VISIONYX (.vxproj).');
  if (data.version !== 1) throw new Error('Versión de proyecto no reconocida. Esta base abre la versión 1.');
  if (data.model !== 'ninguno' && data.model !== 'almendra') throw new Error('Modelo desconocido.');
  if (!Array.isArray(data.levels) || data.levels.length === 0) throw new Error('El proyecto no tiene niveles.');
  if (!Array.isArray(data.plans)) throw new Error('Falta la lista de planos.');

  const levels: Level[] = data.levels.map((item, i) => {
    if (!item || typeof item !== 'object') throw new Error('Nivel inválido.');
    const level = item as Record<string, unknown>;
    return {
      id: str(level.id, `nivel ${i + 1}`),
      name: str(level.name, `nombre del nivel ${i + 1}`),
      elevation: num(level.elevation, `cota del nivel ${i + 1}`),
      visible: level.visible !== false,
      color: typeof level.color === 'string' ? level.color : PALETTE[i % PALETTE.length],
    };
  });
  const ids = new Set(levels.map((level) => level.id));
  if (ids.size !== levels.length) throw new Error('Hay niveles con el mismo identificador.');

  const plans: PlanLayer[] = data.plans.map((item, i) => {
    if (!item || typeof item !== 'object') throw new Error('Plano inválido.');
    const plan = item as Record<string, unknown>;
    const levelId = str(plan.levelId, `nivel del plano ${i + 1}`);
    if (!ids.has(levelId)) throw new Error(`El plano «${String(plan.name ?? i + 1)}» apunta a un nivel que no existe.`);
    const opacity = num(plan.opacity ?? 0.75, `opacidad del plano ${i + 1}`);
    let calibration: PlanCalibration | null = null;
    if (plan.calibration && typeof plan.calibration === 'object') {
      const cal = plan.calibration as Record<string, unknown>;
      const a = cal.a as Record<string, unknown> | undefined;
      const b = cal.b as Record<string, unknown> | undefined;
      if (!a || !b) throw new Error('La calibración está incompleta.');
      calibration = {
        a: { x: num(a.x, 'calibración'), y: num(a.y, 'calibración') },
        b: { x: num(b.x, 'calibración'), y: num(b.y, 'calibración') },
        distanceM: num(cal.distanceM, 'distancia de calibración'),
      };
    }
    const preview = typeof plan.previewJpeg === 'string' && plan.previewJpeg.length > 0 ? plan.previewJpeg : null;
    return {
      id: str(plan.id, `plano ${i + 1}`),
      name: str(plan.name, `nombre del plano ${i + 1}`),
      levelId,
      visible: plan.visible !== false,
      opacity: Math.min(1, Math.max(0.05, opacity)),
      page: Math.max(1, Math.round(num(plan.page ?? 1, 'página'))),
      pageCount: Math.max(1, Math.round(num(plan.pageCount ?? 1, 'páginas'))),
      pageWidthPt: num(plan.pageWidthPt, 'ancho de página'),
      pageHeightPt: num(plan.pageHeightPt, 'alto de página'),
      originX: num(plan.originX ?? 0, 'origen X'),
      originZ: num(plan.originZ ?? 0, 'origen Z'),
      rotationDeg: num(plan.rotationDeg ?? 0, 'rotación'),
      metersPerPoint: plan.metersPerPoint == null ? null : num(plan.metersPerPoint, 'escala'),
      calibration,
      pdfName: typeof plan.pdfName === 'string' ? plan.pdfName : null,
      pdfPath: typeof plan.pdfPath === 'string' ? plan.pdfPath : null,
      previewJpeg: preview,
    };
  });

  return {
    format: 'vxproj',
    version: 1,
    name: str(data.name, 'nombre'),
    model: data.model,
    levels,
    plans,
  };
}

export function suggestedFileName(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N} .\-]+/gu, '').trim() || 'proyecto';
  return clean.toLowerCase().endsWith('.vxproj') ? clean : `${clean}.vxproj`;
}
