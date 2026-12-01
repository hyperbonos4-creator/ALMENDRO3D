/** Cotas del modelo 3D (las mismas con las que se construye la geometría). */
export interface AlmendraLevel {
  id: string;
  name: string;
  elevation: number;
  color: string;
}

export const ALMENDRA_LEVELS: AlmendraLevel[] = [
  { id: 'sot', name: 'Sótano', elevation: -1, color: '#c4a882' },
  { id: 'p1', name: 'Calle y acceso', elevation: 0, color: '#d4b48a' },
  { id: 'p2', name: 'Piso 1', elevation: 1.7, color: '#3ec6ff' },
  { id: 'p3', name: 'Piso 2', elevation: 4.4, color: '#7dcea0' },
  { id: 'p4', name: 'Piso 3', elevation: 7.1, color: '#f0d080' },
  { id: 'p5', name: 'Piso 4', elevation: 9.8, color: '#e09a6a' },
  { id: 'p6', name: 'Piso 5', elevation: 12.5, color: '#c98ad4' },
  { id: 'p7', name: 'Piso 6', elevation: 15.2, color: '#8eb6ff' },
  { id: 'cub', name: 'Cubierta', elevation: 18.3, color: '#d5dae2' },
];
