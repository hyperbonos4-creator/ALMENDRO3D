import { formatLevel, formatMeters } from '@shared/format';
import { planAssets } from '../plans/assets';
import { levelById, planById, type AppState, type Tool } from '../state/store';

export interface ShellHandlers {
  newProject(): void;
  openProject(): void;
  saveProject(): void;
  importPdf(): void;
  loadSample(): void;
  frame(): void;
  setTool(tool: Tool): void;
  selectLevel(id: string): void;
  selectPlan(id: string): void;
  toggleLevel(id: string): void;
  togglePlan(id: string): void;
  addLevel(): void;
  removeLevel(id: string): void;
  removePlan(id: string): void;
  startCalibrate(id: string): void;
  relink(id: string): void;
  renameProject(name: string): void;
  renameLevel(id: string, name: string): void;
  setElevation(id: string, elevation: number): void;
  setLevelColor(id: string, color: string): void;
  renamePlan(id: string, name: string): void;
  setOpacity(id: string, opacity: number): void;
  previewOpacity(id: string, opacity: number): void;
  setPlanLevel(id: string, levelId: string): void;
  setOrigin(id: string, axis: 'x' | 'z', value: number): void;
  setRotation(id: string, degrees: number): void;
  setPage(id: string, page: number): void;
}

const toolbar = document.querySelector<HTMLElement>('#toolbar')!;
const left = document.querySelector<HTMLElement>('#left')!;
const right = document.querySelector<HTMLElement>('#right')!;
const hint = document.querySelector<HTMLElement>('#hint')!;
const hud = document.querySelector<HTMLElement>('#hud')!;
const loading = document.querySelector<HTMLElement>('#loading')!;
const status = document.querySelector<HTMLElement>('#st-msg')!;
const meta = document.querySelector<HTMLElement>('#st-meta')!;

const TOOL_LABEL: Record<Tool, string> = {
  orbit: 'Órbita',
  walk: 'Recorrido',
  measure: 'Medir',
  calibrate: 'Calibrar',
};

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

function icon(path: string): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
}

const I = {
  file: icon('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  folder: icon('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  save: icon('<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h8V4M8 20v-6h8v6"/>'),
  pdf: icon('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M8 13h8M8 17h5"/>'),
  orbit: icon('<circle cx="12" cy="12" r="3"/><path d="M12 3a9 9 0 0 1 8 5M4 16a9 9 0 0 0 8 5"/>'),
  walk: icon('<circle cx="12" cy="5" r="2"/><path d="M8 21l2-6 2 2 2-3 2 7M9 10l3 2 3-2"/>'),
  measure: icon('<path d="M4 17l13-13 3 3L7 20z"/><path d="M14 6l2 2M11 9l2 2M8 12l2 2"/>'),
  frame: icon('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  building: icon('<path d="M4 20V8l8-4 8 4v12"/><path d="M9 20v-6h6v6M9 10h.01M12 10h.01M15 10h.01"/>'),
};

export function mountShell(handlers: ShellHandlers): { render(state: AppState): void } {
  const go = (event: Event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-act]');
    if (!target) return;
    const act = target.dataset.act;
    const id = target.dataset.id ?? '';
    if (act === 'new') handlers.newProject();
    else if (act === 'open') handlers.openProject();
    else if (act === 'save') handlers.saveProject();
    else if (act === 'import') handlers.importPdf();
    else if (act === 'sample') handlers.loadSample();
    else if (act === 'frame') handlers.frame();
    else if (act === 'tool') handlers.setTool(target.dataset.tool as Tool);
    else if (act === 'select-level') handlers.selectLevel(id);
    else if (act === 'select-plan') handlers.selectPlan(id);
    else if (act === 'toggle-level') handlers.toggleLevel(id);
    else if (act === 'toggle-plan') handlers.togglePlan(id);
    else if (act === 'add-level') handlers.addLevel();
    else if (act === 'remove-level') handlers.removeLevel(id);
    else if (act === 'remove-plan') handlers.removePlan(id);
    else if (act === 'calibrate') handlers.startCalibrate(id);
    else if (act === 'relink') handlers.relink(id);
  };
  toolbar.addEventListener('click', go);
  left.addEventListener('click', go);
  right.addEventListener('click', go);

  const onChange = (event: Event) => {
    const input = event.target as HTMLInputElement | HTMLSelectElement | null;
    if (!input || !input.dataset.field) return;
    const id = input.dataset.id ?? '';
    const field = input.dataset.field;
    if (field === 'project-name') handlers.renameProject(input.value);
    else if (field === 'level-name') handlers.renameLevel(id, input.value);
    else if (field === 'level-elev') handlers.setElevation(id, Number(input.value));
    else if (field === 'level-color') handlers.setLevelColor(id, input.value);
    else if (field === 'plan-name') handlers.renamePlan(id, input.value);
    else if (field === 'plan-opacity') handlers.setOpacity(id, Number(input.value));
    else if (field === 'plan-level') handlers.setPlanLevel(id, input.value);
    else if (field === 'plan-x') handlers.setOrigin(id, 'x', Number(input.value));
    else if (field === 'plan-z') handlers.setOrigin(id, 'z', Number(input.value));
    else if (field === 'plan-rot') handlers.setRotation(id, Number(input.value));
    else if (field === 'plan-page') handlers.setPage(id, Number(input.value));
  };
  left.addEventListener('change', onChange);
  right.addEventListener('change', onChange);
  right.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement | null;
    if (input?.dataset.field !== 'plan-opacity') return;
    const label = right.querySelector<HTMLElement>('[data-opacity-label]');
    if (label) label.textContent = `${Math.round(Number(input.value) * 100)} %`;
    handlers.previewOpacity(input.dataset.id ?? '', Number(input.value));
  });

  return { render };
}

function render(state: AppState): void {
  document.title = `VISIONYX Escritorio — ${state.project.name}${state.dirty ? ' ·' : ''}`;
  toolbar.innerHTML = `
    <div class="brand">
      <span class="mark">V</span>
      <span><b>VISIONYX</b><small>Escritorio · v0.1</small></span>
    </div>
    <div class="tools">
      ${btn('new', I.file, 'Nuevo', 'Nuevo proyecto (Ctrl+N)')}
      ${btn('open', I.folder, 'Abrir', 'Abrir proyecto (Ctrl+O)')}
      ${btn('save', I.save, 'Guardar', 'Guardar proyecto (Ctrl+S)')}
      <span class="sep"></span>
      ${btn('import', I.pdf, 'Importar PDF', 'Importar un plano PDF')}
      <span class="sep"></span>
      ${toolBtn('orbit', I.orbit, 'Órbita', state.tool)}
      ${toolBtn('walk', I.walk, 'Recorrer', state.tool)}
      ${toolBtn('measure', I.measure, 'Medir', state.tool)}
      ${btn('frame', I.frame, 'Encuadrar', 'Encuadrar la vista')}
      <span class="sep"></span>
      ${btn('sample', I.building, 'Muestra Almendra', 'Cargar el modelo del Edificio Almendra')}
    </div>`;

  const levelRows = state.project.levels
    .slice()
    .sort((a, b) => b.elevation - a.elevation)
    .map((level) => {
      const selected = state.selection.kind === 'level' && state.selection.id === level.id;
      return `<div class="row${selected ? ' selected' : ''}" data-act="select-level" data-id="${esc(level.id)}">
        <button class="eye" data-act="toggle-level" data-id="${esc(level.id)}" aria-pressed="${level.visible}" title="${level.visible ? 'Ocultar nivel' : 'Mostrar nivel'}">${level.visible ? '●' : '○'}</button>
        <i style="background:${esc(level.color)}"></i>
        <span class="grow">${esc(level.name)}</span>
        <em>${esc(formatLevel(level.elevation))}</em>
      </div>`;
    })
    .join('');

  const planRows = state.project.plans
    .map((plan) => {
      const selected = state.selection.kind === 'plan' && state.selection.id === plan.id;
      const level = levelById(state.project, plan.levelId);
      return `<div class="row${selected ? ' selected' : ''}" data-act="select-plan" data-id="${esc(plan.id)}">
        <button class="eye" data-act="toggle-plan" data-id="${esc(plan.id)}" aria-pressed="${plan.visible}" title="${plan.visible ? 'Ocultar plano' : 'Mostrar plano'}">${plan.visible ? '●' : '○'}</button>
        <span class="grow"><b>${esc(plan.name)}</b><small>${esc(level?.name ?? 'Sin nivel')} · ${plan.metersPerPoint == null ? 'Provisional' : 'Calibrado'}</small></span>
        <span class="bar" title="Opacidad"><i style="width:${Math.round(plan.opacity * 100)}%"></i></span>
      </div>`;
    })
    .join('');

  left.innerHTML = `
    <label class="pname">Proyecto
      <input data-field="project-name" value="${esc(state.project.name)}" />
    </label>
    <div class="hd"><span>Niveles</span><button data-act="add-level" type="button">Añadir</button></div>
    <div class="list">${levelRows}</div>
    <div class="hd"><span>Planos</span></div>
    <div class="list">${planRows || '<p class="empty">Todavía no hay planos. Importe un PDF.</p>'}</div>`;

  right.innerHTML = properties(state);
  status.textContent = state.status;
  meta.textContent = `${TOOL_LABEL[state.tool]} · ${state.dirty ? 'cambios sin guardar' : 'guardado'} · m`;
  loading.hidden = !state.modelLoading;
  const showHint = !state.modelLoading && state.project.model !== 'almendra' && state.project.plans.length === 0;
  hint.hidden = !showHint && !state.modelError;
  hint.innerHTML = state.modelError
    ? `<b>No se pudo construir el modelo</b><span>${esc(state.modelError)}</span>`
    : '<b>Sin modelo cargado</b><span>Importe un plano PDF o cargue la muestra del Edificio Almendra.</span>';
  hud.hidden = state.tool !== 'walk';
  const walk = state.walkLevelId ? levelById(state.project, state.walkLevelId) : null;
  hud.innerHTML = `<div class="cross"></div><p><b>WASD</b> mover · <b>clic</b> mirar con el mouse · <b>Mayús</b> correr</p><p><b>Q / E</b> cambiar de nivel · <b>Esc</b> volver a órbita</p><p class="where">${walk ? `${esc(walk.name)} · ${esc(formatLevel(walk.elevation))}` : ''}</p>`;
}

function btn(act: string, glyph: string, label: string, title: string): string {
  return `<button type="button" data-act="${act}" title="${esc(title)}">${glyph}<span>${esc(label)}</span></button>`;
}

function toolBtn(tool: Tool, glyph: string, label: string, current: Tool): string {
  const on = tool === current ? ' on' : '';
  return `<button type="button" class="tool${on}" data-act="tool" data-tool="${tool}" aria-pressed="${tool === current}" title="${esc(label)}">${glyph}<span>${esc(label)}</span></button>`;
}

function properties(state: AppState): string {
  if (state.selection.kind === 'level') {
    const level = levelById(state.project, state.selection.id);
    if (!level) return summary(state);
    return `<h2>Nivel</h2>
      <label>Nombre<input data-field="level-name" data-id="${esc(level.id)}" value="${esc(level.name)}" /></label>
      <label>Cota (m)<input data-field="level-elev" data-id="${esc(level.id)}" type="number" step="0.01" value="${level.elevation}" /></label>
      <p class="cota">${esc(formatLevel(level.elevation))}</p>
      <label>Color<input data-field="level-color" data-id="${esc(level.id)}" type="color" value="${esc(level.color)}" /></label>
      <p class="note">La cota mueve los planos de este nivel${state.project.model === 'almendra' ? ' y desplaza la planta del modelo' : ''}.</p>
      <button type="button" class="danger" data-act="remove-level" data-id="${esc(level.id)}">Eliminar nivel</button>`;
  }
  if (state.selection.kind === 'plan') {
    const plan = planById(state.project, state.selection.id);
    if (!plan) return summary(state);
    const options = state.project.levels
      .map((level) => `<option value="${esc(level.id)}"${level.id === plan.levelId ? ' selected' : ''}>${esc(level.name)} · ${esc(formatLevel(level.elevation))}</option>`)
      .join('');
    const scale = plan.metersPerPoint == null
      ? 'Provisional: la hoja mide 24 m de ancho. Calibre con dos puntos.'
      : `Calibrado: 1 pt = ${formatMeters(plan.metersPerPoint, 4)} m${plan.calibration ? ` · referencia ${formatMeters(plan.calibration.distanceM)} m` : ''}.`;
    const pages = plan.pageCount > 1
      ? `<label>Página<select data-field="plan-page" data-id="${esc(plan.id)}">${Array.from({ length: plan.pageCount }, (_, i) => `<option value="${i + 1}"${plan.page === i + 1 ? ' selected' : ''}>${i + 1} de ${plan.pageCount}</option>`).join('')}</select></label>`
      : `<p class="note">Página ${plan.page} de ${plan.pageCount}.</p>`;
    const linked = plan.pdfPath || planAssets.hasBytes(plan.id) ? 'PDF vinculado en esta sesión.' : 'Sin PDF vinculado. Se muestra la vista previa guardada, si existe.';
    return `<h2>Plano</h2>
      <label>Nombre<input data-field="plan-name" data-id="${esc(plan.id)}" value="${esc(plan.name)}" /></label>
      <p class="note">${esc(plan.pdfName ?? 'Sin archivo')} · ${esc(linked)}</p>
      <label>Nivel<select data-field="plan-level" data-id="${esc(plan.id)}">${options}</select></label>
      ${pages}
      <label>Opacidad <span data-opacity-label>${Math.round(plan.opacity * 100)} %</span>
        <input data-field="plan-opacity" data-id="${esc(plan.id)}" type="range" min="0.05" max="1" step="0.01" value="${plan.opacity}" />
      </label>
      <div class="pair">
        <label>Desfase X (m)<input data-field="plan-x" data-id="${esc(plan.id)}" type="number" step="0.1" value="${plan.originX}" /></label>
        <label>Desfase Z (m)<input data-field="plan-z" data-id="${esc(plan.id)}" type="number" step="0.1" value="${plan.originZ}" /></label>
      </div>
      <label>Rotación (°)<input data-field="plan-rot" data-id="${esc(plan.id)}" type="number" step="0.5" value="${plan.rotationDeg}" /></label>
      <p class="note">${esc(scale)}</p>
      <div class="actions">
        <button type="button" data-act="calibrate" data-id="${esc(plan.id)}">Calibrar escala</button>
        <button type="button" data-act="relink" data-id="${esc(plan.id)}">Vincular PDF</button>
      </div>
      <button type="button" class="danger" data-act="remove-plan" data-id="${esc(plan.id)}">Quitar plano</button>`;
  }
  return summary(state);
}

function summary(state: AppState): string {
  const distance = state.measure.length === 2
    ? formatMeters(Math.hypot(
      state.measure[1].x - state.measure[0].x,
      state.measure[1].y - state.measure[0].y,
      state.measure[1].z - state.measure[0].z,
    ))
    : null;
  return `<h2>Propiedades</h2>
    <dl>
      <dt>Proyecto</dt><dd>${esc(state.project.name)}</dd>
      <dt>Unidades</dt><dd>metros</dd>
      <dt>Modelo</dt><dd>${state.project.model === 'almendra' ? 'Edificio Almendra' : 'Ninguno'}</dd>
      <dt>Niveles</dt><dd>${state.project.levels.length}</dd>
      <dt>Planos</dt><dd>${state.project.plans.length}</dd>
      ${distance ? `<dt>Medición</dt><dd>${esc(distance)} m</dd>` : ''}
    </dl>
    ${state.project.model === 'almendra' ? '<p class="note">Las cotas de la muestra son las del modelo 3D (plataforma del sótano en N−1,00 y pisos cada 2,70 m), para que cada interruptor coincida con su planta.</p>' : '<p class="note">Un proyecto nuevo usa las cotas del rótulo de PL_A006. Asigne cada plano a su nivel.</p>'}
    <p class="note">Seleccione un nivel o un plano para editarlo. La medición y la calibración se hacen con clic en la vista.</p>`;
}
