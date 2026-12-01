import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');

export default defineConfig({
  root: here,
  base: '/',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    open: true,
    fs: { allow: [here, repoRoot] },
  },
  resolve: {
    alias: {
      three: path.resolve(here, 'node_modules/three'),
      '@shared': path.resolve(here, 'shared'),
    },
  },
  optimizeDeps: {
    include: ['three', 'pdfjs-dist'],
  },
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2500,
  },
});
