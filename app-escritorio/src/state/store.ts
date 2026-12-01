import { createProject, type PlanLayer, type VxProject } from '@shared/project';

export type Tool = 'orbit' | 'walk' | 'measure' | 'calibrate';

export type Selection =
  | { kind: 'none' }
  | { kind: 'level'; id: string }
  | { kind: 'plan'; id: string };

export interface WorldPoint {
  x: number;
  y: number;
  z: number;
}

export interface CalibratePoint extends WorldPoint {
  pdfX: number;
  pdfY: number;
}

export interface AppState {
  project: VxProject;
  filePath: string | null;
  dirty: boolean;
  tool: Tool;
  selection: Selection;
  measure: WorldPoint[];
  calibratePoints: CalibratePoint[];
  status: string;
  modelLoading: boolean;
  modelError: string | null;
  walkLevelId: string | null;
}

const initial = (): AppState => ({
  project: createProject(),
  filePath: null,
  dirty: false,
  tool: 'orbit',
  selection: { kind: 'none' },
  measure: [],
  calibratePoints: [],
  status: 'Listo. Importe un plano o cargue la muestra del Edificio Almendra.',
  modelLoading: false,
  modelError: null,
  walkLevelId: null,
});

type Listener = () => void;

function createStore() {
  let state = initial();
  const listeners = new Set<Listener>();
  let queued = false;
  const emit = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      for (const listener of listeners) listener();
    });
  };
  return {
    get: (): AppState => state,
    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    replace(next: AppState): void {
      state = next;
      emit();
    },
    patch(partial: Partial<AppState>): void {
      state = { ...state, ...partial };
      emit();
    },
    edit(project: VxProject, status?: string): void {
      const selection = stillValid(state.selection, project);
      state = { ...state, project, dirty: true, selection, status: status ?? state.status };
      emit();
    },
  };
}

function stillValid(selection: Selection, project: VxProject): Selection {
  if (selection.kind === 'level' && !project.levels.some((level) => level.id === selection.id)) return { kind: 'none' };
  if (selection.kind === 'plan' && !project.plans.some((plan) => plan.id === selection.id)) return { kind: 'none' };
  return selection;
}

export const store = createStore();

export function levelById(project: VxProject, id: string) {
  return project.levels.find((level) => level.id === id) ?? null;
}

export function planById(project: VxProject, id: string): PlanLayer | null {
  return project.plans.find((plan) => plan.id === id) ?? null;
}
