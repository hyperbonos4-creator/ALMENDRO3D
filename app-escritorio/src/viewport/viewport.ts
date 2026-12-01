import { formatMeters } from '@shared/format';
import {
  pdfToWorld,
  provisionalMetersPerPoint,
  worldToPdf,
  type PlanPlacement,
} from '@shared/calibrate';
import type { Level, PlanLayer } from '@shared/project';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mountAlmendra, type AlmendraHandle } from '../engine/almendraMount';
import { planAssets } from '../plans/assets';
import { levelById, store, type AppState, type CalibratePoint, type Tool, type WorldPoint } from '../state/store';

export interface ViewportHooks {
  onMeasure(point: WorldPoint, reset: boolean): void;
  onCalibrate(point: CalibratePoint): void;
}

const EYE = 1.65;

export class Viewport {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly plans = new THREE.Group();
  private readonly guides = new THREE.Group();
  private readonly markers = new THREE.Group();
  private readonly ground: THREE.Mesh;
  private readonly label: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly fpsEl: HTMLElement;
  private readonly stage: HTMLElement;
  private handle: AlmendraHandle | null = null;
  private booting = false;
  private job = 0;
  private tool: Tool = 'orbit';
  private keys = new Set<string>();
  private yaw = 0.4;
  private pitch = -0.15;
  private down: { x: number; y: number } | null = null;
  private planToken = new Map<string, number>();
  private planSig = new Map<string, string>();
  private planMesh = new Map<string, THREE.Mesh>();
  private guideSig = '';
  private frames = 0;
  private fpsStamp = performance.now();
  private pointerEvent: PointerEvent | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly hooks: ViewportHooks,
  ) {
    this.stage = canvas.parentElement!;
    this.label = document.querySelector<HTMLElement>('#mlabel')!;
    this.cursorEl = document.querySelector<HTMLElement>('#st-cur')!;
    this.fpsEl = document.querySelector<HTMLElement>('#st-fps')!;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.background = new THREE.Color(0x10151c);
    this.scene.fog = new THREE.Fog(0x10151c, 90, 240);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.08, 500);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 180;
    this.controls.screenSpacePanning = true;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.scene.add(new THREE.HemisphereLight(0xc5d4e8, 0x2a241c, 0.7));
    const sun = new THREE.DirectionalLight(0xfff2e0, 1.7);
    sun.position.set(28, 42, 16);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0x9fb4d8, 0.35);
    fill.position.set(-20, 18, -12);
    this.scene.add(fill);
    const grid = new THREE.GridHelper(120, 60, 0x314056, 0x232c3a);
    grid.position.y = 0;
    this.scene.add(grid);
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.name = 'suelo';
    this.scene.add(this.ground, this.plans, this.guides, this.markers);
    this.frameOrigin();
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      this.down = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener('pointerup', (event) => this.onPointerUp(event));
    canvas.addEventListener('pointermove', (event) => { this.pointerEvent = event; });
    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (event) => this.onLook(event));
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  start(): void {
    const loop = () => {
      requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - (this.prev ?? now)) / 1000);
      this.prev = now;
      if (this.tool === 'walk') this.stepWalk(dt);
      else this.controls.update();
      this.readCursor();
      this.updateLabel();
      this.renderer.render(this.scene, this.camera);
      this.frames += 1;
      if (now - this.fpsStamp > 500) {
        this.fpsEl.textContent = `${Math.round((this.frames * 1000) / (now - this.fpsStamp))} fps`;
        this.frames = 0;
        this.fpsStamp = now;
      }
    };
    loop();
  }

  private prev = 0;

  sync(state: AppState): void {
    if (state.tool === 'walk' && this.tool !== 'walk') this.captureLook();
    if (this.tool === 'walk' && state.tool !== 'walk') {
      document.exitPointerLock();
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      this.controls.target.copy(this.camera.position).addScaledVector(dir, 10);
    }
    this.tool = state.tool;
    this.controls.enabled = state.tool !== 'walk';
    this.stage.classList.toggle('is-pick', state.tool === 'measure' || state.tool === 'calibrate');
    this.stage.classList.toggle('is-walk', state.tool === 'walk');
    this.applyModel(state);
    this.applyGuides(state);
    this.applyPlans(state);
    this.applyMarkers(state);
  }

  frame(): void {
    if (store.get().project.model === 'almendra') this.frameAlmendra();
    else this.frameOrigin();
  }

  setPlanOpacity(id: string, opacity: number): void {
    const mesh = this.planMesh.get(id);
    const material = mesh?.material;
    if (material && !Array.isArray(material)) material.opacity = opacity;
  }

  projectPoint(x: number, y: number, z: number): { x: number; y: number; z: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: v.x, y: v.y, z: v.z };
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.camera.aspect = Math.max(0.1, rect.width / Math.max(1, rect.height));
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(rect.width, rect.height, false);
  }

  private frameOrigin(): void {
    this.controls.target.set(0, 1, 0);
    this.camera.position.set(18, 14, 18);
    this.controls.update();
  }

  private frameAlmendra(): void {
    this.controls.target.set(17, 6, 12);
    this.camera.position.set(48, 30, 50);
    this.controls.update();
  }

  private applyModel(state: AppState): void {
    const want = state.project.model === 'almendra';
    if (!want) {
      this.job += 1;
      this.booting = false;
      this.disposeModel();
      return;
    }
    if (this.handle) {
      this.offsetLevels(state);
      return;
    }
    if (this.booting) return;
    const job = ++this.job;
    this.booting = true;
    void this.boot(job);
  }

  private async boot(job: number): Promise<void> {
    store.patch({
      modelLoading: true,
      modelError: null,
      status: 'Construyendo el modelo del Edificio Almendra…',
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    if (job !== this.job) return;
    try {
      const handle = mountAlmendra();
      if (job !== this.job || store.get().project.model !== 'almendra') {
        handle.dispose();
        return;
      }
      this.scene.add(handle.root);
      this.handle = handle;
      this.offsetLevels(store.get());
      store.patch({
        modelLoading: false,
        modelError: null,
        status: 'Modelo Almendra listo. Arrastre para orbitar, o recorra en primera persona.',
      });
      this.frameAlmendra();
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Error al construir el modelo.';
      if (job === this.job) {
        store.patch({
          modelLoading: false,
          modelError: text,
          status: 'No se pudo construir el modelo Almendra.',
        });
      }
    } finally {
      if (job === this.job) this.booting = false;
    }
  }

  private disposeModel(): void {
    if (!this.handle) return;
    this.handle.root.removeFromParent();
    this.handle.dispose();
    this.handle = null;
  }

  private offsetLevels(state: AppState): void {
    if (!this.handle) return;
    for (const level of state.project.levels) {
      const group = this.handle.groups[level.id];
      if (!group) continue;
      const base = this.handle.baseY[level.id] ?? level.elevation;
      group.position.y = level.elevation - base;
      group.visible = level.visible;
    }
  }

  private applyGuides(state: AppState): void {
    let selected = '';
    if (state.selection.kind === 'level') selected = state.selection.id;
    else if (state.selection.kind === 'plan') {
      const id = state.selection.id;
      selected = state.project.plans.find((plan) => plan.id === id)?.levelId ?? '';
    }
    const sig = `${state.project.model}|${selected}|${state.project.levels.map((level) => `${level.id}:${level.elevation}:${level.visible}:${level.color}`).join(',')}`;
    if (sig === this.guideSig) return;
    this.guideSig = sig;
    this.clearGroup(this.guides, true);
    if (state.project.model === 'almendra' || !selected) return;
    for (const level of state.project.levels) {
      if (!level.visible || level.id !== selected) continue;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 30),
        new THREE.MeshBasicMaterial({
          color: level.color,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = level.elevation;
      mesh.userData.noPick = false;
      this.guides.add(mesh);
    }
  }

  private applyPlans(state: AppState): void {
    const alive = new Set(state.project.plans.map((plan) => plan.id));
    for (const [id, mesh] of this.planMesh) {
      if (alive.has(id)) continue;
      this.removePlanMesh(id, mesh);
    }
    state.project.plans.forEach((plan, index) => {
      const level = levelById(state.project, plan.levelId);
      const sig = planSignature(plan);
      if (this.planSig.get(plan.id) !== sig || !this.planMesh.has(plan.id)) void this.rebuildPlan(plan, sig);
      const mesh = this.planMesh.get(plan.id);
      if (mesh && level) placePlan(mesh, plan, level, index);
    });
  }

  private async rebuildPlan(plan: PlanLayer, sig: string): Promise<void> {
    const token = (this.planToken.get(plan.id) ?? 0) + 1;
    this.planToken.set(plan.id, token);
    let canvas: HTMLCanvasElement;
    try {
      canvas = await planAssets.raster(plan);
    } catch (error) {
      store.patch({ status: error instanceof Error ? error.message : 'No se pudo dibujar el plano.' });
      return;
    }
    if (this.planToken.get(plan.id) !== token) return;
    const previous = this.planMesh.get(plan.id);
    if (previous) this.removePlanMesh(plan.id, previous);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const mPer = plan.metersPerPoint ?? provisionalMetersPerPoint(plan.pageWidthPt);
    const geo = new THREE.PlaneGeometry(plan.pageWidthPt * mPer, plan.pageHeightPt * mPer);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: plan.opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
    mesh.name = `plano:${plan.id}`;
    mesh.userData.planId = plan.id;
    this.plans.add(mesh);
    this.planMesh.set(plan.id, mesh);
    this.planSig.set(plan.id, sig);
    const state = store.get();
    const current = state.project.plans.find((item) => item.id === plan.id);
    const level = current ? levelById(state.project, current.levelId) : null;
    const index = state.project.plans.findIndex((item) => item.id === plan.id);
    if (current && level) placePlan(mesh, current, level, index);
  }

  private removePlanMesh(id: string, mesh: THREE.Mesh): void {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    const material = mesh.material;
    if (material instanceof THREE.Material) {
      const textured = material as THREE.MeshBasicMaterial;
      textured.map?.dispose();
      textured.dispose();
    }
    this.planMesh.delete(id);
    this.planSig.delete(id);
  }

  private applyMarkers(state: AppState): void {
    this.clearGroup(this.markers, true);
    const points = state.tool === 'calibrate' ? state.calibratePoints : state.measure;
    const color = state.tool === 'calibrate' ? 0xd4b48a : 0x3ec6ff;
    this.addSegment(points, color);
    if (state.selection.kind === 'plan') {
      const selectedId = state.selection.id;
      const plan = state.project.plans.find((item) => item.id === selectedId);
      const level = plan ? levelById(state.project, plan.levelId) : null;
      if (plan?.calibration && level) {
        const placement = placementOf(plan, level.elevation + 0.05);
        const a = pdfToWorld(placement, plan.calibration.a);
        const b = pdfToWorld(placement, plan.calibration.b);
        this.addSegment([a, b], 0xd4b48a);
      }
    }
  }

  private addSegment(points: { x: number; y: number; z: number }[], color: number): void {
    for (const point of points) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 16, 12),
        new THREE.MeshBasicMaterial({ color }),
      );
      marker.position.set(point.x, point.y, point.z);
      marker.userData.noPick = true;
      this.markers.add(marker);
    }
    if (points.length >= 2) {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points.map((point) => new THREE.Vector3(point.x, point.y, point.z))),
        new THREE.LineBasicMaterial({ color, depthTest: false }),
      );
      line.userData.noPick = true;
      line.renderOrder = 4;
      this.markers.add(line);
    }
  }

  private onPointerUp(event: PointerEvent): void {
    if (!this.down || event.button !== 0) return;
    const moved = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y);
    this.down = null;
    if (moved > 5) return;
    if (this.tool === 'walk') {
      this.canvas.requestPointerLock();
      return;
    }
    if (this.tool !== 'measure' && this.tool !== 'calibrate') return;
    this.setPointer(event);
    const state = store.get();
    if (this.tool === 'calibrate') {
      if (state.selection.kind !== 'plan') {
        store.patch({ status: 'Seleccione un plano antes de calibrar.' });
        return;
      }
      const selectedId = state.selection.id;
      const mesh = this.planMesh.get(selectedId);
      if (!mesh) {
        store.patch({ status: 'El plano todavía se está dibujando.' });
        return;
      }
      const hit = this.raycaster.intersectObject(mesh, false)[0];
      if (!hit) {
        store.patch({ status: 'El clic no cayó sobre el plano.' });
        return;
      }
      const plan = state.project.plans.find((item) => item.id === selectedId);
      const level = plan ? levelById(state.project, plan.levelId) : null;
      if (!plan || !level) return;
      const pdf = worldToPdf(placementOf(plan, level.elevation), hit.point);
      this.hooks.onCalibrate({ x: hit.point.x, y: hit.point.y, z: hit.point.z, pdfX: pdf.x, pdfY: pdf.y });
      return;
    }
    const hits = this.raycaster.intersectObjects([this.handle?.root, this.plans, this.guides, this.ground].filter(Boolean) as THREE.Object3D[], true);
    const hit = hits.find((item) => item.object.visible && !item.object.userData.noPick);
    if (!hit) {
      store.patch({ status: 'No hay geometría bajo el cursor.' });
      return;
    }
    const reset = state.measure.length >= 2;
    this.hooks.onMeasure({ x: hit.point.x, y: hit.point.y, z: hit.point.z }, reset);
  }

  private readCursor(): void {
    const event = this.pointerEvent;
    if (!event) return;
    this.pointerEvent = null;
    this.setPointer(event);
    const hits = this.raycaster.intersectObjects([this.handle?.root, this.plans, this.guides, this.ground].filter(Boolean) as THREE.Object3D[], true);
    const hit = hits.find((item) => item.object.visible && !item.object.userData.noPick);
    this.cursorEl.textContent = hit
      ? `X ${formatMeters(hit.point.x)}   Y ${formatMeters(hit.point.y)}   Z ${formatMeters(hit.point.z)}`
      : '—';
  }

  private setPointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  private updateLabel(): void {
    const points = store.get().measure;
    if (points.length < 2 || this.tool === 'walk') {
      this.label.hidden = true;
      return;
    }
    const mid = new THREE.Vector3(
      (points[0].x + points[1].x) / 2,
      (points[0].y + points[1].y) / 2,
      (points[0].z + points[1].z) / 2,
    );
    const ndc = mid.clone().project(this.camera);
    if (ndc.z > 1) {
      this.label.hidden = true;
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    this.label.hidden = false;
    this.label.style.left = `${(ndc.x * 0.5 + 0.5) * rect.width}px`;
    this.label.style.top = `${(-ndc.y * 0.5 + 0.5) * rect.height}px`;
    const distance = new THREE.Vector3(points[0].x, points[0].y, points[0].z).distanceTo(new THREE.Vector3(points[1].x, points[1].y, points[1].z));
    this.label.textContent = `${formatMeters(distance)} m`;
  }

  private onLook(event: MouseEvent): void {
    if (document.pointerLockElement !== this.canvas) return;
    this.yaw -= event.movementX * 0.0022;
    this.pitch -= event.movementY * 0.0022;
    this.pitch = Math.max(-1.15, Math.min(1.15, this.pitch));
    this.applyLook();
  }

  private captureLook(): void {
    const state = store.get();
    const level = state.project.levels.find((item) => item.id === state.walkLevelId) ?? state.project.levels[0];
    const eye = (level?.elevation ?? 0) + EYE;
    if (state.project.model === 'almendra') {
      this.camera.position.set(-4, eye, 2.4);
      this.yaw = Math.PI / 2;
      this.pitch = -0.08;
      this.applyLook();
      return;
    }
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.yaw = Math.atan2(dir.x, -dir.z);
    this.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)), -0.45, 0.35);
    this.camera.position.y = eye;
    this.applyLook();
  }

  private applyLook(): void {
    const cos = Math.cos(this.pitch);
    this.camera.lookAt(
      this.camera.position.x + Math.sin(this.yaw) * cos,
      this.camera.position.y + Math.sin(this.pitch),
      this.camera.position.z - Math.cos(this.yaw) * cos,
    );
  }

  private stepWalk(dt: number): void {
    const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 9 : 4.2) * dt;
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.camera.position.addScaledVector(forward, speed);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.camera.position.addScaledVector(forward, -speed);
    const strafe = new THREE.Vector3(-forward.z, 0, forward.x);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.camera.position.addScaledVector(strafe, speed);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.camera.position.addScaledVector(strafe, -speed);
    const state = store.get();
    const level = state.project.levels.find((item) => item.id === state.walkLevelId) ?? state.project.levels[0];
    if (level) this.camera.position.y = level.elevation + EYE;
    this.applyLook();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (typingTarget(event.target)) return;
    if (this.tool === 'walk') this.keys.add(event.code);
  }

  private clearGroup(group: THREE.Group, dispose: boolean): void {
    for (const child of [...group.children]) {
      child.removeFromParent();
      if (!dispose) continue;
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const material = mesh.material;
      if (material && !Array.isArray(material)) material.dispose?.();
    }
  }
}

function typingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
}

function planSignature(plan: PlanLayer): string {
  return [plan.page, plan.pageWidthPt, plan.pageHeightPt, plan.metersPerPoint ?? 'p', plan.previewJpeg?.length ?? 0, plan.pdfName ?? ''].join(':');
}

function placementOf(plan: PlanLayer, elevation: number): PlanPlacement {
  return {
    pageWidthPt: plan.pageWidthPt,
    pageHeightPt: plan.pageHeightPt,
    metersPerPoint: plan.metersPerPoint ?? provisionalMetersPerPoint(plan.pageWidthPt),
    originX: plan.originX,
    originZ: plan.originZ,
    rotationDeg: plan.rotationDeg,
    elevation,
  };
}

function placePlan(mesh: THREE.Mesh, plan: PlanLayer, level: Level, index: number): void {
  mesh.position.set(plan.originX, level.elevation + 0.04 + index * 0.012, plan.originZ);
  mesh.rotation.y = (plan.rotationDeg * Math.PI) / 180;
  mesh.visible = plan.visible && level.visible;
  const material = mesh.material;
  if (!Array.isArray(material)) {
    material.opacity = plan.opacity;
    material.transparent = plan.opacity < 0.999;
  }
}
