import type { VxBridge } from './platform/types';

declare global {
  interface Window {
    vx?: VxBridge;
    __vx?: {
      state: () => unknown;
      loading: () => boolean;
      projectPoint: (x: number, y: number, z: number) => { x: number; y: number; z: number };
    };
  }
}

export {};
