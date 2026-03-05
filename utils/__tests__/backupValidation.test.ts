import { describe, expect, it } from 'vitest';

import {
    BACKUP_VERSION,
    TABLE_NAMES,
    validateBackupOrThrow,
    type DatabaseBackup,
} from '@/utils/backupValidation';

function createValidBackup(): DatabaseBackup {
  return {
    exportedAt: new Date().toISOString(),
    version: BACKUP_VERSION,
    tables: {
      db_version: [{ id: 1, version: BACKUP_VERSION }],
      settings: [{ key: 'meta_mensal', value: '4000' }],
      shifts: [{ id: 1, start_time: new Date().toISOString(), start_km: 1000 }],
      rides: [{ id: 1, shift_id: 1, platform: 'Uber', amount: 10, timestamp: new Date().toISOString() }],
      fuel_logs: [{ id: 1, date: new Date().toISOString(), current_km: 1010, liters: 10, total_paid: 50, price_per_liter: 5 }],
      expenses: [{ id: 1, category: 'Lavagem', amount: 25, date: new Date().toISOString() }],
      maintenance_reminders: [{ id: 1, title: 'Troca de Oleo', last_km: 1000, interval_km: 10000 }],
      fixed_costs: [{ id: 1, name: 'IPVA', annual_amount: 1200, enabled: 1 }],
    },
  };
}

describe('validateBackupOrThrow', () => {
  it('accepts a valid backup payload', () => {
    const backup = createValidBackup();
    const validated = validateBackupOrThrow(backup);
    expect(validated.version).toBe(BACKUP_VERSION);
    expect(Object.keys(validated.tables)).toEqual(TABLE_NAMES);
  });

  it('rejects incompatible versions', () => {
    const backup = createValidBackup();
    backup.version = BACKUP_VERSION + 1;
    expect(() => validateBackupOrThrow(backup)).toThrow(/Backup incompatível/i);
  });

  it('rejects missing required table', () => {
    const backup = createValidBackup() as unknown as { tables: Record<string, unknown[]> };
    delete backup.tables.rides;
    expect(() => validateBackupOrThrow(backup)).toThrow(/tabela obrigatória/i);
  });

  it('rejects rows missing required columns', () => {
    const backup = createValidBackup();
    backup.tables.settings = [{ key: 'meta_mensal' }];
    expect(() => validateBackupOrThrow(backup)).toThrow(/coluna obrigatória/i);
  });
});
