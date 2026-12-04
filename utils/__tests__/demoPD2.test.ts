import { describe, expect, it } from 'vitest';
import { generateMockBackup } from '../../database/mockSeedGenerator';
import { validateBackupOrThrow } from '../backupValidation';
import { workShiftSegmentDetails } from '../trackingRoute';

describe('Demonstração PD2', () => {
  it('gera seis meses até o instante da carga e mantém as corridas ligadas aos turnos', () => {
    const now = new Date(2026, 11, 4, 17);
    const { tables } = validateBackupOrThrow(generateMockBackup(now.toISOString()));
    const shifts = tables.shifts as { id: number; end_time: string; route_polyline: string | null }[];
    const rides = tables.rides as { shift_id: number }[];
    const months = new Set(shifts.map(s => new Date(s.end_time).getMonth()));
    expect([...months]).toEqual([6, 7, 8, 9, 10, 11]);
    expect(shifts.every(s => Date.parse(s.end_time) <= now.getTime())).toBe(true);
    const ids = new Set(shifts.map(s => s.id));
    expect(rides.every(r => ids.has(r.shift_id))).toBe(true);
    const route = shifts.find(s => s.route_polyline)?.route_polyline;
    const segments = workShiftSegmentDetails(JSON.parse(route ?? '[]'));
    expect(segments).toHaveLength(2);
    expect(segments[0].stops).toHaveLength(1);
    expect(tables.energy_logs).toEqual(expect.arrayContaining([
      expect.objectContaining({ total_paid: null }), expect.objectContaining({ total_paid: 0 }),
    ]));
  });
});
