import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calibrateScale,
  pdfToWorld,
  provisionalMetersPerPoint,
  recenterAfterScale,
  worldToPdf,
  type PlanPlacement,
} from './calibrate';
import { formatLevel } from './format';

const plan: PlanPlacement = {
  pageWidthPt: 1000,
  pageHeightPt: 500,
  metersPerPoint: 0.01,
  originX: 4,
  originZ: -2,
  rotationDeg: 0,
  elevation: 1.5,
};

test('un punto PDF vuelve al mismo sitio del mundo', () => {
  const samples = [
    { x: 0, y: 0 },
    { x: 1000, y: 500 },
    { x: 250, y: 400 },
    { x: 10, y: 490 },
  ];
  for (const pdf of samples) {
    const world = pdfToWorld(plan, pdf);
    const back = worldToPdf(plan, world);
    assert.ok(Math.abs(back.x - pdf.x) < 1e-6);
    assert.ok(Math.abs(back.y - pdf.y) < 1e-6);
    assert.equal(world.y, plan.elevation);
  }
});

test('la rotación también cierra el viaje de ida y vuelta', () => {
  const turned = { ...plan, rotationDeg: 37 };
  const pdf = { x: 620, y: 180 };
  const back = worldToPdf(turned, pdfToWorld(turned, pdf));
  assert.ok(Math.abs(back.x - pdf.x) < 1e-6);
  assert.ok(Math.abs(back.y - pdf.y) < 1e-6);
});

test('dos puntos y una distancia real dan metros por punto', () => {
  const scale = calibrateScale({ x: 100, y: 80 }, { x: 500, y: 80 }, 10);
  assert.ok(Math.abs(scale - 10 / 400) < 1e-12);
});

test('al calibrar, el punto medio se queda quieto', () => {
  const a = { x: 100, y: 200 };
  const b = { x: 700, y: 260 };
  const before = pdfToWorld(plan, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const next = calibrateScale(a, b, 12);
  const origin = recenterAfterScale(plan, a, b, next);
  const after = pdfToWorld({ ...plan, metersPerPoint: next, ...origin }, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  assert.ok(Math.abs(after.x - before.x) < 1e-6);
  assert.ok(Math.abs(after.z - before.z) < 1e-6);
});

test('la escala provisional deja la hoja en 24 m de ancho', () => {
  assert.equal(provisionalMetersPerPoint(800), 24 / 800);
});

test('las cotas se leen como en un plano', () => {
  assert.equal(formatLevel(0), 'N±0,00');
  assert.equal(formatLevel(1.7), 'N+1,70');
  assert.equal(formatLevel(-2.96), 'N−2,96');
});
