const meters = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const metersLong = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export function formatMeters(n: number, digits: 2 | 4 = 2): string {
  if (!Number.isFinite(n)) return '—';
  return (digits === 4 ? metersLong : meters).format(n);
}

/** Cota arquitectónica: N+1,70 · N−2,96 · N±0,00 */
export function formatLevel(elevation: number): string {
  if (!Number.isFinite(elevation)) return '—';
  if (Math.abs(elevation) < 0.0005) return 'N±0,00';
  const sign = elevation > 0 ? '+' : '−';
  return `N${sign}${formatMeters(Math.abs(elevation))}`;
}
