type Coordinate = { latitude: number; longitude: number };

// Grade angular fixa. Cada retângulo reúne células vizinhas da mesma faixa de latitude.
const CELLS_PER_DEGREE = 400;

export function workShiftArea(points: readonly Coordinate[]) {
  const rows = new Map<number, Set<number>>();
  for (const { latitude, longitude } of points) {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) continue;
    const row = Math.min(90 * CELLS_PER_DEGREE - 1, Math.floor(latitude * CELLS_PER_DEGREE));
    const column = Math.min(180 * CELLS_PER_DEGREE - 1, Math.floor(longitude * CELLS_PER_DEGREE));
    const columns = rows.get(row);
    if (columns) columns.add(column);
    else rows.set(row, new Set([column]));
  }

  const areas: { key: string; coordinates: Coordinate[] }[] = [];
  for (const [row, columns] of rows) {
    const sorted = [...columns].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      const first = sorted[i];
      while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++;
      const west = first / CELLS_PER_DEGREE;
      const east = (sorted[i] + 1) / CELLS_PER_DEGREE;
      const south = row / CELLS_PER_DEGREE;
      const north = (row + 1) / CELLS_PER_DEGREE;
      areas.push({ key: `${row}/${first}`, coordinates: [
        { latitude: south, longitude: west }, { latitude: south, longitude: east },
        { latitude: north, longitude: east }, { latitude: north, longitude: west },
      ] });
    }
  }
  return areas;
}
