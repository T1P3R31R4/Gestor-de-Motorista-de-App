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
      vehicles: [
        {
          id: 1,
          vehicle_type: 'carros',
          car_function: 'trabalho',
          car_model: 'Onix Plus',
          km_atual: 50000,
          work_platforms: JSON.stringify(['Uber', '99']),
        },
      ],
      shifts: [{ id: 1, start_time: new Date().toISOString(), start_km: 1000, veiculo_id: 1 }],
      trip_gps_retention: [],
      energy_logs: [],
      rides: [{ id: 1, shift_id: 1, platform: 'Uber', amount: 10, timestamp: new Date().toISOString() }],
      fuel_logs: [{ id: 1, date: new Date().toISOString(), current_km: 1010, liters: 10, total_paid: 50, price_per_liter: 5, veiculo_id: 1 }],
      expenses: [{ id: 1, category: 'Lavagem', amount: 25, date: new Date().toISOString(), veiculo_id: 1 }],
      maintenance_reminders: [{ id: 1, title: 'Troca de Oleo', last_km: 1000, interval_km: 10000, veiculo_id: 1 }],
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

  it('accepts a legacy v4 backup without vehicles table and normalizes it', () => {
    const backup: DatabaseBackup = {
      exportedAt: new Date().toISOString(),
      version: 4,
      tables: {
        db_version: [{ id: 1, version: 4 }],
        settings: [{ key: 'meta_mensal', value: '4000' }],
        shifts: [{ id: 1, start_time: new Date().toISOString(), start_km: 1000 }],
        rides: [{ id: 1, shift_id: 1, platform: 'Uber', amount: 10, timestamp: new Date().toISOString() }],
        fuel_logs: [{ id: 1, date: new Date().toISOString(), current_km: 1010, liters: 10, total_paid: 50, price_per_liter: 5 }],
        expenses: [{ id: 1, category: 'Lavagem', amount: 25, date: new Date().toISOString() }],
        maintenance_reminders: [{ id: 1, title: 'Troca de Oleo', last_km: 1000, interval_km: 10000 }],
        fixed_costs: [{ id: 1, name: 'IPVA', annual_amount: 1200, enabled: 1 }],
      },
    };
    const validated = validateBackupOrThrow(backup);
    expect(validated.version).toBe(4);
    expect(Array.isArray(validated.tables.vehicles)).toBe(true);
    expect(Array.isArray(validated.tables.trip_gps_retention)).toBe(true);
  });

  it('rejects incompatible versions', () => {
    const backup = createValidBackup();
    backup.version = 999;
    expect(() => validateBackupOrThrow(backup)).toThrow(/Backup incompatível/i);
  });

  it('rejects missing required table in v6', () => {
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
