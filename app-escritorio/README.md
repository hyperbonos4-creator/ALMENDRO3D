# VISIONYX Escritorio (v0.1)

Base de la aplicación de escritorio para trabajar el Edificio Almendra como se hacía a mano en el visor: abrir un proyecto, calcar planos PDF por nivel, calibrar la escala y recorrer el modelo en 3D. La interfaz está en español.

Esta revisión se usa en el **navegador**. El instalador de Windows no forma parte de este paso: el proceso principal de Electron y el puente (`electron/`) quedan aislados para empaquetarlos después.

## Requisitos

Node.js 20 o posterior.

## Arranque

Desde esta carpeta (`app-escritorio/`):

```bash
npm install
npm run dev
```

`npm run dev` abre la aplicación en el navegador (Vite, puerto 5173). Si el sistema no tiene un navegador asociado, la terminal muestra la dirección `http://127.0.0.1:5173`.

Comprobaciones:

```bash
npm test
npm run typecheck
```

`npm run build` genera la interfaz estática en `dist-web/`. No crea un instalador.

## Qué hace la v0.1

- Cascarón oscuro: barra superior, panel de proyecto y capas a la izquierda, vista 3D al centro, propiedades a la derecha y barra de estado.
- Proyectos `.vxproj` (JSON): nuevo, abrir y guardar. En el navegador, guardar descarga el archivo.
- Importar un PDF (`pdfjs-dist`) como plano de un nivel. La opacidad, el nivel, el desfase y la rotación se editan en propiedades.
- Calibrar la escala: dos clics sobre el plano y la distancia real en metros. Hasta entonces la hoja se muestra con 24 m de ancho.
- Cada plano queda en la cota de su nivel (N±). Ocultar un nivel oculta también sus planos.
- Vista en órbita y recorrido en primera persona (WASD, clic para mirar, Q/E para cambiar de nivel).
- Medir una distancia en la vista 3D.
- Muestra **Edificio Almendra**: el mismo modelo del visor (interiores, sótano y fachada), con un interruptor por nivel.

Un proyecto nuevo trae las cotas del rótulo de PL_A006 (sótano N−2,96, calle N±0,00, pisos hasta la cubierta N+20,30). La muestra usa las cotas con las que está construida la geometría (plataforma del sótano en N−1,00 y pisos cada 2,70 m), para que cada interruptor coincida con su planta.

## Formato `.vxproj`

JSON de versión 1. Guarda niveles, planos, escala y una vista previa JPEG de cada hoja para poder reabrir el calco. No guarda el PDF. La ruta del archivo solo se rellena cuando la aplicación corre bajo Electron.

Los PDF y los `.vxproj` están en `.gitignore`. No se versionan planos ni secretos.

## De dónde sale el modelo

El cargador `src/engine/almendraMount.js` reutiliza el motor del repositorio, sin copiarlo:

- `src/src/interior.js` — plantas, escalera y ascensor
- `src/src/sot10.js` — sótano
- `src/src/style8.js` — fachada
- `datos/scene.json` y `datos/interior.json`

No se importa `main.js`: ese archivo arma la interfaz del HTML publicado.

## Electron, para más adelante

`electron/main.ts` y `electron/preload.ts` abren la misma interfaz y exponen `window.vx` (diálogos nativos de abrir, guardar y leer PDF). En el navegador esa API no está y se usan el selector de archivos y la descarga.

`npm run dev` no lanza Electron y este paquete no incluye `electron` ni `electron-builder`. El instalador NSIS de Windows se conectará aquí en un paso posterior.
