/**
 * Monta el Edificio Almendra reutilizando el motor del visor web:
 * interior.js (plantas, escalera, ascensor), sot10.js (sótano) y style8.js (fachada).
 * main.js no se importa: ata la interfaz del HTML publicado.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALMENDRA_LEVELS } from '../../shared/almendraLevels.ts';
import { buildWorld } from '../../../src/src/interior.js';
import { buildSotano } from '../../../src/src/sot10.js';
import { buildFacadeFloor, facadeModel, makeTex8, plantMats, tropicalGeo } from '../../../src/src/style8.js';
import { makeTextures } from '../../../src/src/tex.js';
import { vehicleMaterials } from '../../../src/src/vehicles.js';
import scene from '../../../datos/scene.json';
import interior from '../../../datos/interior.json';

function shapeOf(p) {
  const s = new THREE.Shape(p.o.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const hole of p.h || []) s.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))));
  return s;
}

function extrude(list, y0, h) {
  const geos = list.map((poly) => {
    const geo = new THREE.ExtrudeGeometry(shapeOf(poly), { depth: h, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, y0, 0);
    return geo.index ? geo.toNonIndexed() : geo;
  });
  return mergeGeometries(geos);
}

function addWindows(parent, skin) {
  const geos = [];
  for (const seg of skin || []) {
    if (seg.code === 'V-7' || (seg.k !== 'win' && seg.k !== 'open')) continue;
    const dx = seg.b[0] - seg.a[0];
    const dz = seg.b[1] - seg.a[1];
    const length = Math.hypot(dx, dz) || 1;
    const sill = seg.k === 'open' ? 0.06 : (seg.sill ?? 0.8);
    const head = seg.k === 'open' ? 1 : (seg.head ?? 2.2);
    const height = Math.max(0.05, head - sill);
    const geo = new THREE.BoxGeometry(length, height, 0.02);
    geo.rotateY(-Math.atan2(dz, dx));
    geo.translate((seg.a[0] + seg.b[0]) / 2, sill + height / 2, (seg.a[1] + seg.b[1]) / 2);
    geos.push(geo.index ? geo.toNonIndexed() : geo);
  }
  if (!geos.length) return;
  const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({
    color: 0x8aa4b5, metalness: 0.55, roughness: 0.08, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  mesh.name = 'vidrio';
  parent.add(mesh);
}

function disposeTree(root) {
  const materials = new Set();
  const textures = new Set();
  root.traverse((obj) => {
    obj.geometry?.dispose?.();
    const list = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
    for (const material of list) {
      if (!material || materials.has(material)) continue;
      materials.add(material);
      for (const key of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
        const texture = material[key];
        if (texture?.dispose && !textures.has(texture)) {
          textures.add(texture);
          texture.dispose();
        }
      }
      material.dispose?.();
    }
  });
}

export function mountAlmendra() {
  const root = new THREE.Group();
  root.name = 'almendra';
  const groups = {};
  const baseY = {};
  for (const level of ALMENDRA_LEVELS) {
    const group = new THREE.Group();
    group.name = level.id;
    groups[level.id] = group;
    baseY[level.id] = level.elevation;
    root.add(group);
  }
  const lv = (id) => {
    if (!groups[id]) {
      const group = new THREE.Group();
      group.name = id;
      groups[id] = group;
      baseY[id] = 0;
      root.add(group);
    }
    return { g: groups[id] };
  };

  try {
    const T8 = makeTex8();
    const world = buildWorld({ I: interior, S: scene, lv, T: makeTextures(), M: {}, isMobile: false, T8 });
    if (world?.cab) root.add(world.cab);

    const VMAT = vehicleMaterials();
    VMAT.trim.side = THREE.DoubleSide;
    VMAT.rim.side = THREE.DoubleSide;
    VMAT.tyre.side = THREE.DoubleSide;
    buildSotano({ lv, T8, PM8: plantMats(T8), tropicalGeo, shapeOf, VMAT });

    const mats = {
      stuccoVC: new THREE.MeshStandardMaterial({ color: 0xffffff, map: T8.stucco, roughness: 0.87, vertexColors: true }),
      slatVC: new THREE.MeshStandardMaterial({
        color: 0xffffff, map: T8.slats, roughness: 0.71, vertexColors: true,
        normalMap: T8.slatsN, normalScale: new THREE.Vector2(1.1, 1.1),
      }),
      grey: new THREE.MeshStandardMaterial({ color: 0xb5b1aa, map: T8.rough, roughness: 0.95 }),
      spandrel: new THREE.MeshStandardMaterial({ color: 0x2c2e31, roughness: 0.32, metalness: 0.35 }),
    };
    const facade = facadeModel(scene);
    for (const level of ALMENDRA_LEVELS) {
      if (!/^p[2-7]$/.test(level.id)) continue;
      const host = new THREE.Group();
      host.name = 'fachada';
      host.position.y = level.elevation;
      host.add(buildFacadeFloor(facade, level.elevation, mats));
      addWindows(host, scene.skin);
      groups[level.id].add(host);
    }

    if (scene.foot2?.length && groups.cub) {
      const roof = new THREE.Mesh(
        extrude(scene.foot2, 18.1, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xb7b4ad, roughness: 0.86 }),
      );
      roof.name = 'cubierta';
      groups.cub.add(roof);
    }
  } catch (error) {
    disposeTree(root);
    throw error;
  }

  return { root, groups, baseY, dispose: () => disposeTree(root) };
}
