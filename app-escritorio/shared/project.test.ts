import assert from 'node:assert/strict';
import test from 'node:test';
import { almendraProject, createProject, parseProject, serializeProject } from './project';

test('un proyecto nuevo trae las cotas de la lámina', () => {
  const project = createProject();
  assert.equal(project.model, 'ninguno');
  assert.equal(project.levels[0].name, 'Sótano');
  assert.equal(project.levels[0].elevation, -2.96);
  assert.equal(project.levels.find((level) => level.name === 'Calle')?.elevation, 0);
  assert.equal(project.levels.at(-1)?.elevation, 20.3);
});

test('la muestra Almendra usa los identificadores del modelo', () => {
  const project = almendraProject();
  assert.equal(project.model, 'almendra');
  assert.deepEqual(project.levels.map((level) => level.id), ['sot', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'cub']);
  assert.equal(project.levels.find((level) => level.id === 'p2')?.elevation, 1.7);
});

test('guardar y abrir devuelve el mismo proyecto', () => {
  const project = createProject('Torre norte');
  project.plans.push({
    id: 'pl-1',
    name: 'Planta',
    levelId: project.levels[1].id,
    visible: true,
    opacity: 0.6,
    page: 1,
    pageCount: 2,
    pageWidthPt: 842,
    pageHeightPt: 595,
    originX: 1,
    originZ: 2,
    rotationDeg: 0,
    metersPerPoint: null,
    calibration: null,
    pdfName: 'planta.pdf',
    pdfPath: null,
    previewJpeg: null,
  });
  const again = parseProject(serializeProject(project));
  assert.equal(again.name, 'Torre norte');
  assert.equal(again.plans[0].opacity, 0.6);
  assert.equal(again.plans[0].levelId, project.levels[1].id);
});

test('un archivo que no es vxproj se rechaza', () => {
  assert.throws(() => parseProject('{"format":"otro","version":1}'), /VISIONYX/);
  assert.throws(() => parseProject('no-json'), /JSON/);
});
