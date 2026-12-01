// Sótano según el plano nuevo (AutoCAD, 1 lámina). Escala medida en los rectángulos
// blancos de las plazas: 171.8 pt = 2.50 m y 309.2 pt = 4.50 m → 68.72 pt/m.
// Origen (413.4, 138.7) para que el pozo 2.45×1.70 caiga sobre el de PL_A002.
// PDF y hacia abajo = +z (sur). El acceso oeste es x chico.

export const EMT_OD = 0.0234; // 3/4" EMT, diámetro exterior
export const EMT_R = 0.20; // radio de los barridos (mayor que el mínimo de código, ~114 mm)
export const CLEAR_H = 2.25; // eje del tubo sobre la rasante; el bajo queda a 2.24 m

export function floorY(x, z) {
  // Pasillo oriente: baja hacia el sur al 13.6 % y llega a N−2.96 en z = 20.95.
  // El resto del piso empalma con ese pasillo sin escalón: en el acceso (z chico)
  // el borde oeste está en la calle, y hacia el sur baja al sótano.
  if (z > 21.05) return -2.96;
  const slope = Math.min(0, -2.96 + 0.136 * Math.max(0, 20.95 - z));
  if (x >= 24.15) return slope;
  const k = Math.min(1, Math.max(0, (z - 6.2) / 3));
  const west = -2.96 * k;
  const t = Math.min(1, Math.max(0, x / 24.15));
  return west + (slope - west) * t;
}

const rect = (x0, x1, z0, z1) => ({ o: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], h: [] });

export const ROOMS = [
  { id: 'aseo', name: 'C. Aseo', plan: 'C.ASEO', area: 2.18, poly: rect(9.55, 11.00, -0.86, 0.75) },
  { id: 'elec', name: 'C. Eléctrico / Telecom', plan: 'C.ELECTRICO', area: 2.18, poly: rect(11.00, 12.45, -0.86, 0.75) },
  { id: 'util1', name: 'C. Útil 1', plan: 'C.UTIL 1', area: 3.42, poly: rect(16.76, 18.05, 7.05, 9.70) },
  { id: 'util2', name: 'C. Útil 2', plan: 'C.UTIL 2', area: 3.45, poly: rect(18.05, 19.35, 7.05, 9.70) },
];

// Columnas de 0,40 m en el muro, no en la boca de la plaza ni en el eje del pasillo.
// El pozo de 0,44 m junto a la plaza 1 no es columna: se dibuja como rehundido en el piso.
export const COLS = [
  [8.034, 8.434, 0.624, 1.024], [13.336, 13.736, 0.624, 1.024], [16.744, 17.144, 0.624, 1.024],
  [27.024, 27.424, 0.624, 1.024],
  [8.015, 8.415, 6.40, 6.80], [13.336, 13.736, 6.40, 6.80], [16.654, 17.054, 6.40, 6.80],
  [27.024, 27.424, 5.05, 5.45], [27.024, 27.424, 12.30, 12.70], [27.024, 27.424, 17.25, 17.65], [27.024, 27.424, 20.55, 20.95],
  [16.20, 16.60, 12.69, 13.09], [16.20, 16.60, 16.79, 17.19],
].map(([x0, x1, z0, z1]) => rect(x0, x1, z0, z1));
export const PIT = [13.336, 13.776, 4.480, 4.920];

// Muros: perímetro del nuevo sótano y divisiones de cuartos. Cada uno es una faja.
function band(x0, z0, x1, z1, t = 0.18, perim = false) {
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1;
  const nx = -dz / L * t / 2, nz = dx / L * t / 2;
  return { o: [[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]], h: [], a: [x0, z0], b: [x1, z1], perim };
}
export const WALLS = [
  // Jamba norte: entra 7 cm detrás de la hoja para que no quede ranura, sin tapar la cara de la puerta.
  band(0.02, 0.61, 0.90, 0.61, 0.18, true),
  band(0.90, 0.61, 0.90, 0.78, 0.18, true),
  band(0.90, 0.78, 9.91, 0.77, 0.18, true),
  // Muro norte del acceso, con los vanos de C. ASEO (0,80 m) y C. ELÉCTRICO (0,80 m).
  band(9.91, 0.77, 9.95, 0.768, 0.18, true),
  band(10.75, 0.726, 11.32, 0.697, 0.18, true),
  band(12.12, 0.655, 12.61, 0.63, 0.18, true),
  band(12.61, 0.63, 20.81, 0.15, 0.18, true),
  band(20.81, 0.15, 27.45, 0.43, 0.18, true),
  band(27.40, 0.43, 27.27, 26.07, 0.18, true),
  band(27.27, 26.07, 17.02, 25.45, 0.18, true),
  band(17.02, 25.45, 16.46, 12.04, 0.18, true),
  // El muro oeste no sigue hasta la escalera: junto al núcleo el parqueadero queda abierto, como en el render.
  band(16.70, 9.70, 16.79, 6.26, 0.18, true),
  band(16.79, 6.26, 14.09, 6.40, 0.18, true),
  band(14.09, 6.40, 8.12, 6.55, 0.18, true),
  band(8.12, 6.55, 8.05, 3.95, 0.18, true),
  band(8.05, 3.95, 0.15, 3.82, 0.18, true),
  // cuartos norte
  band(9.55, -0.86, 12.45, -0.86),
  band(9.55, -0.86, 9.55, 0.78),
  band(12.45, -0.86, 12.45, 0.70),
  band(11.00, -0.86, 11.00, 0.72),
  // útiles: puertas de 0,80 al norte (hacia la rampa), con mochetas 0,37 / 0,10 / 0,42 del plano
  band(16.76, 7.05, 17.12, 7.05),
  band(17.92, 7.05, 18.02, 7.05),
  band(18.82, 7.05, 19.35, 7.05),
  band(16.76, 9.70, 19.35, 9.70),
  band(16.76, 7.05, 16.76, 9.70),
  band(19.35, 7.05, 19.35, 9.70),
  band(18.05, 7.20, 18.05, 9.55),
];

export const SPOTS = [
  { n: 1, r: [8.115, 13.336, 3.886, 6.386], aisle: 'n', axis: 'x', nose: -1, t: 'sedan', c: 0xe8e6e1 },
  { n: 2, r: [17.106, 21.925, 0.369, 2.765], aisle: 's', axis: 'x', nose: -1, t: 'hatch', c: 0xd8d8d4 },
  { n: 3, r: [22.325, 24.674, 0.311, 5.010], aisle: 's', t: 'hatch', c: 0x8d1d24 },
  { n: 4, r: [24.674, 27.024, 0.411, 5.410], aisle: 's', t: 'hatch', c: 0xe4e4e1 },
  { n: 5, r: [21.889, 24.389, 12.692, 17.192], aisle: 's', t: 'sedan', c: 0xc5c8cc },
  { n: 6, r: [19.390, 21.889, 12.692, 17.192], aisle: 's', t: 'sedan', c: 0xf2f2f0 },
  { n: 7, r: [17.122, 19.622, 20.953, 25.453], aisle: 'n', t: 'hatch', c: 0xc8cbcf },
  { n: 8, r: [19.622, 22.123, 20.953, 25.453], aisle: 'n', t: 'sedan', c: 0x111214 },
  { n: 9, r: [22.123, 24.622, 20.953, 25.453], aisle: 'n', t: 'suv', c: 0x16171a },
  { n: 10, r: [24.622, 27.122, 20.953, 25.453], aisle: 'n', t: 'sedan', c: 0xeceae6 },
];

// Bahía 2,71 × 4,50. Divisiones 1,12 + 1,12 + 1,12 + 1,14 (áreas 3,04 y 3,09 m²).
export const MOTO_X = [16.676, 19.390];
export const MOTO_Z = [[12.692, 13.812], [13.812, 14.932], [14.932, 16.052], [16.052, 17.192]];
// Misma planta que la escalera tipo (PL_A002): 7 huellas de 0,30 y descanso de 1,00.
// Así el tramo del parqueadero queda encima del de los pisos, no un metro al oeste.
// land0 marca el vidrio del parqueadero; coincide con el borde oeste de la planta tipo.
export const PARK_STAIR = { x0: 21.36, x1: 23.46, xl: 24.46, z0: 9.69, zm: 10.69, z1: 11.69, land0: 21.36 };
// Una sola plataforma plana bajo la escalera y el descanso del ascensor.
// El pasillo baja al 13,6 %; la plataforma se nivela en la cota más alta de esa huella.
export const DECK = { x0: 19.30, x1: 24.58, z0: 9.52, z1: 11.92 };
function deckSurface() {
  let y = floorY(20.0, 9.55);
  for (let x = DECK.x0; x <= DECK.x1 + 0.01; x += 0.4) {
    for (let z = DECK.z0; z <= DECK.z1 + 0.01; z += 0.4) y = Math.max(y, floorY(x, z));
  }
  return y + 0.02;
}
export const PARK_CORE_Y = deckSurface();

// Centro del tubo, absoluto. Tramo recto por el muro norte del acceso, a 2.25 m de la rasante.
export function trayPoint(x) {
  return { x, y: floorY(x, 0.62) + CLEAR_H, z: 0.62 };
}

// Puntos del eje, con barridos de radio EMT_R. El barrido de la jamba y el de la entrada al cuarto son los únicos quiebres.
export function emtCenterline() {
  const R = EMT_R, zWall = 0.62;
  const raw = [];
  raw.push([0.08, 0.28]);
  const cxA = 0.08 + R, czA = zWall - R;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (Math.PI / 2) * (i / 8);
    raw.push([cxA + R * Math.cos(a), czA + R * Math.sin(a)]);
  }
  const xTurn = 11.15 - R;
  raw.push([xTurn, zWall]);
  for (let i = 1; i <= 8; i++) {
    const a = Math.PI / 2 - (Math.PI / 2) * (i / 8);
    raw.push([xTurn + R * Math.cos(a), (zWall - R) + R * Math.sin(a)]);
  }
  raw.push([11.15, 0.05]);
  return raw.map(([x, z]) => ({ x, z, y: floorY(x, 0.62) + CLEAR_H }));
}

export const PULL_BOXES = [
  { id: 'CJ1', name: 'jamba del acceso', x: 0.08, z: 0.28 },
  { id: 'CJ2', name: 'mitad del tramo recto', x: 6.0, z: 0.62 },
  { id: 'CJ3', name: 'entrada a C. Eléctrico', x: 11.15, z: 0.05 },
];
