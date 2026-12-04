export const BACKUP_VERSION = 8;
export const SUPPORTED_BACKUP_VERSIONS = [4, 5, 6, 7, 8];

export const TABLE_NAMES = [
  'db_version',
  'settings',
  'vehicles',
  'shifts',
  'trip_gps_retention',
  'rides',
  'fuel_logs',
  'energy_logs',
  'expenses',
  'maintenance_reminders',
  'fixed_costs',
] as const;

export type TableName = (typeof TABLE_NAMES)[number];

const REQUIRED_COLUMNS: Record<TableName, string[]> = {
  db_version: ['id', 'version'],
  settings: ['key', 'value'],
  vehicles: ['id', 'vehicle_type', 'car_function', 'km_atual'],
  shifts: ['id', 'start_time', 'start_km'],
  trip_gps_retention: ['shift_id', 'classified_at', 'raw_expires_at', 'route_expires_at'],
  rides: ['id', 'shift_id', 'platform', 'amount', 'timestamp'],
  energy_logs: ['id','veiculo_id','date','current_km','source','quantity','total_paid','charging_site','is_full_tank'],
  fuel_logs: ['id', 'date', 'current_km', 'liters', 'total_paid', 'price_per_liter'],
  expenses: ['id', 'category', 'amount', 'date'],
  maintenance_reminders: ['id', 'title', 'last_km', 'interval_km'],
  fixed_costs: ['id', 'name', 'annual_amount', 'enabled'],
};

export interface DatabaseBackup {
  exportedAt: string;
  version: number;
  tables: Record<string, unknown[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateBackupOrThrow(parsed: unknown): DatabaseBackup {
  if (!isRecord(parsed)) {
    throw new Error('Backup invalido: formato de objeto esperado.');
  }

  const exportedAt = parsed.exportedAt;
  if (typeof exportedAt !== 'string' || !exportedAt.trim()) {
    throw new Error('Backup invalido: campo exportedAt ausente.');
  }

  const version = parsed.version;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new Error('Backup invalido: campo version ausente ou invalido.');
  }

  if (!SUPPORTED_BACKUP_VERSIONS.includes(version)) {
    throw new Error(
      `Backup incompatível: versão ${version}. Esta versão do app aceita backups das versões ${SUPPORTED_BACKUP_VERSIONS.join(', ')}.`
    );
  }

  const tables = parsed.tables;
  if (!isRecord(tables)) {
    throw new Error('Backup invalido: estrutura de tabelas ausente.');
  }

  // Compatibilidade com backups de versão anterior (ex: v4 ou v5) que não tinham a tabela vehicles
  if (version < 6 && !Array.isArray(tables.vehicles)) {
    tables.vehicles = [];
  }

  if (version < 7 && !Array.isArray(tables.trip_gps_retention)) {
    tables.trip_gps_retention = [];
  }

  if (version < 8) tables.energy_logs = [];

  const normalizedTables: Record<string, unknown[]> = {};

  for (const table of TABLE_NAMES) {
    const rows = tables[table];
    if (!Array.isArray(rows)) {
      throw new Error(`Backup invalido: tabela obrigatória ausente ou inválida (${table}).`);
    }

    normalizedTables[table] = rows;

    const requiredColumns = REQUIRED_COLUMNS[table] ?? [];
    for (const row of rows) {
      if (!isRecord(row)) {
        throw new Error(`Backup invalido: linha inválida na tabela ${table}.`);
      }

      for (const column of requiredColumns) {
        if (!(column in row)) {
          throw new Error(`Backup invalido: coluna obrigatória '${column}' ausente em ${table}.`);
        }
      }
    }
  }

  return {
    exportedAt,
    version,
    tables: normalizedTables,
  };
}
