import type { Group } from 'three';

export interface AlmendraHandle {
  root: Group;
  groups: Record<string, Group>;
  /** Cota en la que se construyó cada grupo, en metros. */
  baseY: Record<string, number>;
  dispose(): void;
}

export function mountAlmendra(): AlmendraHandle;
