import {
  calibrateScale,
  provisionalMetersPerPoint,
  recenterAfterScale,
  type PlanPlacement,
} from '@shared/calibrate';
import { formatLevel, formatMeters } from '@shared/format';
import {
  almendraProject,
  createProject,
  nextLevelColor,
  parseProject,
  serializeProject,
  suggestedFileName,
  uid,
  type Level,
  type PlanLayer,
  type VxProject,
} from '@shared/project';
import { planAssets } from './plans/assets';
import { previewJpeg, renderPdfPage } from './plans/pdf';
import { platform } from './platform/browser';
import { levelById, planById, store, type AppState, type CalibratePoint, type Selection, type Tool, type WorldPoint } from './state/store';
import { askDistance, confirmDialog } from './ui/modal';
import { mountShell } from './ui/shell';
import { Viewport } from './viewport/viewport';

const TOOL_STATUS: Record<Tool, string> = {
  orbit: 'Órbita: arrastre con el botón izquierdo, desplace con el derecho y acerque con la rueda.',
  walk: 'Recorrido: clic en la vista para mirar. WASD mueve, Mayús corre, Q y E cambian de nivel.',
  measure: 'Medir: clic en el primer punto y luego en el segundo.',
  calibrate: 'Calibración: clic en el primer punto del plano.',
};

export function start(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#view');
  if (!canvas) throw new Error('No está el lienzo de la vista.');
  const viewport = new Viewport(canvas, {
    onMeasure: measure,
    onCalibrate: (point) => { void calibrate(point); },
  });
  const shell = mountShell({
    newProject: () => { void newProject(); },
    openProject: () => { void openProject(); },
    saveProject: () => { void saveProject(); },
    importPdf: () => { void importPdf(); },
    loadSample: () => { void loadSample(); },
    frame: () => viewport.frame(),
    setTool,
    selectLevel: (id) => store.patch({ selection: { kind: 'level', id } }),
    selectPlan: (id) => store.patch({ selection: { kind: 'plan', id } }),
    toggleLevel,
    togglePlan,
    addLevel,
    removeLevel: (id) => { void removeLevel(id); },
    removePlan,
    startCalibrate,
    relink: (id) => { void relink(id); },
    renameProject: (name) => commit(editProject(store.get().project, { name: name.trim() || 'Proyecto sin título' }), 'Nombre actualizado.'),
    renameLevel: (id, name) => updateLevel(id, { name: name.trim() || 'Nivel' }, 'Nivel renombrado.'),
    setElevation: (id, elevation) => {
      if (!Number.isFinite(elevation)) return;
      updateLevel(id, { elevation }, `Cota ${formatLevel(elevation)}.`);
    },
    setLevelColor: (id, color) => updateLevel(id, { color }),
    renamePlan: (id, name) => updatePlan(id, { name: name.trim() || 'Plano' }, 'Plano renombrado.'),
    setOpacity: (id, opacity) => updatePlan(id, { opacity }),
    previewOpacity: (id, opacity) => viewport.setPlanOpacity(id, opacity),
    setPlanLevel: (id, levelId) => updatePlan(id, { levelId }, 'Plano asignado al nivel.'),
    setOrigin: (id, axis, value) => {
      if (!Number.isFinite(value)) return;
      updatePlan(id, axis === 'x' ? { originX: value } : { originZ: value }, 'Plano desplazado.');
    },
    setRotation: (id, degrees) => {
      if (!Number.isFinite(degrees)) return;
      updatePlan(id, { rotationDeg: degrees }, 'Plano girado.');
    },
    setPage: (id, page) => { void setPage(id, page); },
  });

  const draw = () => {
    const state = store.get();
    shell.render(state);
    viewport.sync(state);
  };
  store.subscribe(draw);
  draw();
  viewport.start();
  window.addEventListener('keydown', (event) => onKey(event));

  if (import.meta.env.DEV) {
    window.__vx = {
      state: () => store.get(),
      loading: () => store.get().modelLoading,
      projectPoint: (x, y, z) => viewport.projectPoint(x, y, z),
    };
  }
}

function onKey(event: KeyboardEvent): void {
  const target = event.target;
  const typing = target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
  if (typing) return;
  if (event.ctrlKey || event.metaKey) {
    if (event.code === 'KeyN') { event.preventDefault(); void newProject(); }
    else if (event.code === 'KeyO') { event.preventDefault(); void openProject(); }
    else if (event.code === 'KeyS') { event.preventDefault(); void saveProject(); }
    return;
  }
  const state = store.get();
  if (event.code === 'Escape') {
    if (state.tool === 'walk' || state.tool === 'calibrate') {
      store.patch({ tool: 'orbit', calibratePoints: [], status: TOOL_STATUS.orbit });
    } else if (state.measure.length) {
      store.patch({ measure: [], status: 'Medición borrada.' });
    }
    return;
  }
  if (state.tool === 'walk' && (event.code === 'KeyQ' || event.code === 'KeyE')) {
    const levels = state.project.levels.filter((level) => level.visible).sort((a, b) => a.elevation - b.elevation);
    if (!levels.length) return;
    const index = Math.max(0, levels.findIndex((level) => level.id === state.walkLevelId));
    const next = levels[(index + (event.code === 'KeyE' ? 1 : levels.length - 1)) % levels.length];
    store.patch({ walkLevelId: next.id, status: `Recorrido en ${next.name} (${formatLevel(next.elevation)}).` });
  }
}

function busy(state: AppState): boolean {
  return state.dirty || state.project.plans.length > 0 || state.project.model === 'almendra' || state.project.name !== 'Proyecto sin título';
}

async function confirmReplace(title: string): Promise<boolean> {
  if (!busy(store.get())) return true;
  return confirmDialog(title, 'El proyecto actual se reemplaza. Si hay cambios sin guardar, se pierden.', 'Reemplazar');
}

async function newProject(): Promise<void> {
  if (!await confirmReplace('¿Empezar un proyecto nuevo?')) return;
  planAssets.clear();
  openState(createProject(), null, 'Proyecto nuevo. Los niveles traen las cotas de PL_A006.');
}

async function loadSample(): Promise<void> {
  if (!await confirmReplace('¿Cargar la muestra del Edificio Almendra?')) return;
  planAssets.clear();
  openState(almendraProject(), null, 'Muestra Almendra. Cada nivel enciende o apaga su planta.');
}

async function openProject(): Promise<void> {
  const picked = await platform().pickProject();
  if (!picked) return;
  if (!await confirmReplace('¿Abrir este proyecto?')) return;
  let project: VxProject;
  try {
    project = parseProject(picked.text);
  } catch (error) {
    store.patch({ status: error instanceof Error ? error.message : 'No se pudo abrir el proyecto.' });
    return;
  }
  planAssets.clear();
  for (const plan of project.plans) {
    if (!plan.pdfPath) continue;
    const data = await platform().readFile(plan.pdfPath);
    if (data) planAssets.setBytes(plan.id, data);
  }
  openState(project, picked.path, `Proyecto abierto: ${project.name}.`);
}

async function saveProject(): Promise<void> {
  const state = store.get();
  const saved = await platform().saveProject(suggestedFileName(state.project.name), serializeProject(state.project), state.filePath);
  if (!saved) return;
  store.patch({
    dirty: false,
    filePath: saved.path ?? state.filePath,
    status: saved.path ? `Proyecto guardado en ${saved.name}.` : `Se descargó ${saved.name}.`,
  });
}

async function importPdf(): Promise<void> {
  const picked = await platform().pickPdf();
  if (!picked) return;
  await addPdf(picked.name, picked.path, picked.data, null);
}

async function relink(id: string): Promise<void> {
  const picked = await platform().pickPdf();
  if (!picked) return;
  await addPdf(picked.name, picked.path, picked.data, id);
}

async function addPdf(name: string, path: string | null, data: Uint8Array, replaceId: string | null): Promise<void> {
  let rendered;
  try {
    rendered = await renderPdfPage(data, 1);
  } catch (error) {
    store.patch({ status: `No se pudo leer el PDF. ${error instanceof Error ? error.message : ''}`.trim() });
    return;
  }
  const state = store.get();
  const id = replaceId ?? uid('pl');
  planAssets.setBytes(id, data);
  const preview = previewJpeg(rendered.canvas);
  const previous = replaceId ? planById(state.project, replaceId) : null;
  const sameSheet = previous != null
    && Math.abs(previous.pageWidthPt - rendered.pageWidthPt) < 1
    && Math.abs(previous.pageHeightPt - rendered.pageHeightPt) < 1;
  const levelId = previous?.levelId ?? defaultLevelId(state);
  const plan: PlanLayer = {
    id,
    name: previous?.name ?? name.replace(/\.pdf$/i, ''),
    levelId,
    visible: previous?.visible ?? true,
    opacity: previous?.opacity ?? 0.72,
    page: 1,
    pageCount: rendered.pageCount,
    pageWidthPt: rendered.pageWidthPt,
    pageHeightPt: rendered.pageHeightPt,
    originX: previous?.originX ?? (state.project.model === 'almendra' ? 17 : 0),
    originZ: previous?.originZ ?? (state.project.model === 'almendra' ? 13 : 0),
    rotationDeg: previous?.rotationDeg ?? 0,
    metersPerPoint: sameSheet ? previous.metersPerPoint : null,
    calibration: sameSheet ? previous.calibration : null,
    pdfName: name,
    pdfPath: path,
    previewJpeg: preview,
  };
  const plans = previous
    ? state.project.plans.map((item) => item.id === id ? plan : item)
    : [...state.project.plans, plan];
  commit(
    { ...state.project, plans },
    previous ? `PDF vinculado a «${plan.name}».` : `Plano «${plan.name}» importado. Calibre la escala con dos puntos.`,
    { kind: 'plan', id },
  );
}

async function setPage(id: string, page: number): Promise<void> {
  const data = planAssets.getBytes(id);
  const plan = planById(store.get().project, id);
  if (!plan) return;
  if (!data) {
    store.patch({ status: 'Vuelva a vincular el PDF para cambiar de página.' });
    return;
  }
  try {
    const rendered = await renderPdfPage(data, page);
    planAssets.setBytes(id, data);
    updatePlan(id, {
      page,
      pageCount: rendered.pageCount,
      pageWidthPt: rendered.pageWidthPt,
      pageHeightPt: rendered.pageHeightPt,
      previewJpeg: previewJpeg(rendered.canvas),
      metersPerPoint: null,
      calibration: null,
    }, `Página ${page}. La escala quedó provisional: vuelva a calibrar.`);
  } catch (error) {
    store.patch({ status: error instanceof Error ? error.message : 'No se pudo cambiar de página.' });
  }
}

function measure(point: WorldPoint, reset: boolean): void {
  const previous = reset ? [] : store.get().measure;
  const points = [...previous, point];
  if (points.length < 2) {
    store.patch({ measure: points, status: 'Medición: clic en el segundo punto.' });
    return;
  }
  const distance = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y, points[1].z - points[0].z);
  store.patch({ measure: points, status: `Distancia: ${formatMeters(distance)} m. Otro clic empieza de nuevo.` });
}

async function calibrate(point: CalibratePoint): Promise<void> {
  const state = store.get();
  if (state.selection.kind !== 'plan') return;
  const planId = state.selection.id;
  const points = [...state.calibratePoints, point];
  if (points.length < 2) {
    store.patch({ calibratePoints: points, status: 'Calibración: clic en el segundo punto del plano.' });
    return;
  }
  store.patch({ calibratePoints: points, status: 'Escriba la distancia real entre los dos puntos.' });
  const distance = await askDistance();
  if (distance == null) {
    store.patch({ calibratePoints: [], tool: 'orbit', status: 'Calibración cancelada.' });
    return;
  }
  const current = store.get();
  const plan = planById(current.project, planId);
  const level = plan ? levelById(current.project, plan.levelId) : null;
  if (!plan || !level) return;
  const placement: PlanPlacement = {
    pageWidthPt: plan.pageWidthPt,
    pageHeightPt: plan.pageHeightPt,
    metersPerPoint: plan.metersPerPoint ?? provisionalMetersPerPoint(plan.pageWidthPt),
    originX: plan.originX,
    originZ: plan.originZ,
    rotationDeg: plan.rotationDeg,
    elevation: level.elevation,
  };
  const a = { x: points[0].pdfX, y: points[0].pdfY };
  const b = { x: points[1].pdfX, y: points[1].pdfY };
  try {
    const metersPerPoint = calibrateScale(a, b, distance);
    const origin = recenterAfterScale(placement, a, b, metersPerPoint);
    const roundMm = (value: number) => Math.round(value * 1000) / 1000;
    const project = mapPlan(current.project, planId, {
      metersPerPoint,
      originX: roundMm(origin.originX),
      originZ: roundMm(origin.originZ),
      calibration: { a, b, distanceM: distance },
    });
    store.replace({
      ...current,
      project,
      dirty: true,
      tool: 'orbit',
      calibratePoints: [],
      selection: { kind: 'plan', id: planId },
      status: `Escala calibrada: 1 pt = ${formatMeters(metersPerPoint, 4)} m (${formatMeters(distance)} m entre los puntos).`,
    });
  } catch (error) {
    store.patch({
      calibratePoints: [],
      status: error instanceof Error ? error.message : 'No se pudo calibrar.',
    });
  }
}

function setTool(tool: Tool): void {
  const state = store.get();
  let walkLevelId = state.walkLevelId;
  if (tool === 'walk') {
    const levels = [...state.project.levels].sort((a, b) => a.elevation - b.elevation);
    const current = levels.find((level) => level.id === walkLevelId);
    walkLevelId = current?.id ?? levels.find((level) => level.elevation === 0)?.id ?? levels[0]?.id ?? null;
  }
  store.patch({
    tool,
    walkLevelId,
    calibratePoints: tool === 'calibrate' ? [] : state.calibratePoints,
    status: TOOL_STATUS[tool],
  });
}

function startCalibrate(id: string): void {
  store.patch({
    tool: 'calibrate',
    selection: { kind: 'plan', id },
    calibratePoints: [],
    status: TOOL_STATUS.calibrate,
  });
}

function toggleLevel(id: string): void {
  const level = levelById(store.get().project, id);
  if (!level) return;
  updateLevel(id, { visible: !level.visible }, level.visible ? `${level.name} oculto.` : `${level.name} visible.`);
  store.patch({ selection: { kind: 'level', id } });
}

function togglePlan(id: string): void {
  const plan = planById(store.get().project, id);
  if (!plan) return;
  updatePlan(id, { visible: !plan.visible }, plan.visible ? `${plan.name} oculto.` : `${plan.name} visible.`);
  store.patch({ selection: { kind: 'plan', id } });
}

function addLevel(): void {
  const project = store.get().project;
  const elevation = project.levels.reduce((max, level) => Math.max(max, level.elevation), 0) + 2.7;
  const level: Level = {
    id: uid('nv'),
    name: 'Nivel nuevo',
    elevation,
    visible: true,
    color: nextLevelColor(project.levels),
  };
  commit({ ...project, levels: [...project.levels, level] }, 'Nivel añadido. Ajuste su cota.', { kind: 'level', id: level.id });
}

async function removeLevel(id: string): Promise<void> {
  const project = store.get().project;
  if (project.levels.length < 2) {
    store.patch({ status: 'El proyecto tiene que conservar al menos un nivel.' });
    return;
  }
  const level = levelById(project, id);
  if (!level) return;
  if (!await confirmDialog('¿Eliminar este nivel?', `Se quita «${level.name}». Los planos de ese nivel pasan a otro.`, 'Eliminar')) return;
  const fallback = project.levels.find((item) => item.id !== id)!;
  const latest = store.get().project;
  commit({
    ...latest,
    levels: latest.levels.filter((item) => item.id !== id),
    plans: latest.plans.map((plan) => plan.levelId === id ? { ...plan, levelId: fallback.id } : plan),
  }, `Nivel «${level.name}» eliminado.`, { kind: 'none' });
}

function removePlan(id: string): void {
  const plan = planById(store.get().project, id);
  if (!plan) return;
  planAssets.drop(id);
  commit({
    ...store.get().project,
    plans: store.get().project.plans.filter((item) => item.id !== id),
  }, `Plano «${plan.name}» quitado.`, { kind: 'none' });
}

function updateLevel(id: string, patch: Partial<Level>, status?: string): void {
  const project = store.get().project;
  commit({
    ...project,
    levels: project.levels.map((level) => level.id === id ? { ...level, ...patch } : level),
  }, status ?? store.get().status, store.get().selection);
}

function updatePlan(id: string, patch: Partial<PlanLayer>, status?: string): void {
  commit(mapPlan(store.get().project, id, patch), status ?? store.get().status, store.get().selection);
}

function mapPlan(project: VxProject, id: string, patch: Partial<PlanLayer>): VxProject {
  return { ...project, plans: project.plans.map((plan) => plan.id === id ? { ...plan, ...patch } : plan) };
}

function editProject(project: VxProject, patch: Partial<VxProject>): VxProject {
  return { ...project, ...patch };
}

function commit(project: VxProject, status: string, selection?: Selection): void {
  const current = store.get();
  store.replace({ ...current, project, dirty: true, status, selection: selection ?? current.selection });
}

function openState(project: VxProject, filePath: string | null, status: string): void {
  store.replace({
    project,
    filePath,
    dirty: false,
    tool: 'orbit',
    selection: { kind: 'none' },
    measure: [],
    calibratePoints: [],
    status,
    modelLoading: false,
    modelError: null,
    walkLevelId: project.levels.find((level) => level.elevation === 0)?.id ?? project.levels[0]?.id ?? null,
  });
}

function defaultLevelId(state: AppState): string {
  if (state.selection.kind === 'level') return state.selection.id;
  if (state.selection.kind === 'plan') {
    const plan = planById(state.project, state.selection.id);
    if (plan) return plan.levelId;
  }
  return state.project.levels.find((level) => level.name.startsWith('Calle'))?.id
    ?? state.project.levels.find((level) => level.elevation === 0)?.id
    ?? state.project.levels[0].id;
}
