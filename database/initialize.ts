import { logger } from '@/utils/logger';
import * as SQLite from 'expo-sqlite';
import { getDatabase } from './connection';
import { migrateTripRetentionV10 } from './tripRetention';

async function ensureColumnExists(
  db: SQLite.SQLiteDatabase,
  tableName: string,
  columnName: string,
  alterSql: string
) {
  const info = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tableName});`);
  const exists = info.some((col) => col.name === columnName);
  if (exists) return;

  logger.warn({
    context: 'Database.initialize',
    message: `Coluna ausente detectada (${tableName}.${columnName}). Aplicando auto-reparo do schema.`,
  });
  await db.execAsync(alterSql);
}

// Evita que o layout e a tarefa GPS headless executem a mesma migração
// simultaneamente. Se falhar, uma próxima chamada poderá tentar de novo.
let initializationPromise: Promise<void> | null = null;
export function ensureDatabaseInitialized(): Promise<void> {
  if (!initializationPromise) {
    initializationPromise = initializeDatabase().catch((error) => {
      initializationPromise = null;
      throw error;
    });
  }
  return initializationPromise;
}

/**
 * Caminho rápido para tarefas headless: não executa todas as migrações a cada
 * lote de GPS. Em instalação nova/upgrade, aguarda a inicialização V8 uma vez.
 */
let trackingSchemaReady = false;
export async function ensureTrackingSchemaReady(): Promise<void> {
  if (trackingSchemaReady) return;
  const db = await getDatabase();
  try {
    const row = await db.getFirstAsync<{ version: number }>('SELECT version FROM db_version WHERE id = 1');
    if ((row?.version ?? 0) >= 12) {
      // Garante que um db_version restaurado ou inconsistente não esconda
      // colunas faltantes após uma importação/interrupção.
      await db.getFirstAsync('SELECT work_activity, capture_mode, session_kind, lifecycle_state, deleted_at, trash_expires_at FROM shifts LIMIT 1');
      await db.getFirstAsync('SELECT shift_id FROM trip_gps_retention LIMIT 1');
      await db.getFirstAsync('SELECT id FROM energy_history LIMIT 1');
      trackingSchemaReady = true;
      return;
    }
  } catch {
    // Banco novo ou com schema anterior. Executa o bootstrap normal.
  }
  await ensureDatabaseInitialized();
  trackingSchemaReady = true;
}

export async function initializeDatabase() {
  const db = await getDatabase();

  // ============================================================
  // 🧹 LIMPEZA DE VERSÕES ANTIGAS (CRUCIAL PARA O SEU ERRO)
  // ============================================================

  // Tenta verificar se a tabela db_version tem a coluna 'id'
  try {
    // Se isso falhar, é porque a tabela não tem ID ou não existe.
    // O select 'id' vai dar erro se a coluna não existir.
    await db.getFirstAsync('SELECT id FROM db_version LIMIT 1');
  } catch (e) {
    // Se deu erro, significa que estamos com a versão "bugada" antiga.
    // Vamos matar a tabela antiga para criar a nova correta.
    logger.warn({ context: 'Database.initialize', message: 'Tabela db_version antiga detectada. Recriando.' });
    await db.execAsync('DROP TABLE IF EXISTS db_version;');
  }

  // ============================================================
  // 1. GARANTIA DE ESTRUTURA (AGORA VAI FUNCIONAR)
  // ============================================================

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    -- Agora sim, cria a tabela correta com ID (se não existir)
    CREATE TABLE IF NOT EXISTS db_version (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      version INTEGER NOT NULL
    );

    -- Tabelas Principais (Já com a estrutura FINAL da V2)
    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start_time TEXT NOT NULL,
      end_time TEXT,
      start_km INTEGER NOT NULL,
      end_km INTEGER,
      total_breaks INTEGER DEFAULT 0,
      veiculo_id INTEGER,
      vehicle_id INTEGER,
      status TEXT DEFAULT 'completed',
      route_polyline TEXT,
      car_function TEXT,
      capture_mode TEXT NOT NULL DEFAULT 'legacy',
      session_kind TEXT NOT NULL DEFAULT 'trip',
      lifecycle_state TEXT,
      deleted_at TEXT,
      trash_expires_at TEXT,
      restore_lifecycle_state TEXT,
      restore_status TEXT
    );

    CREATE TABLE IF NOT EXISTS rides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shift_id INTEGER NOT NULL,
      platform TEXT NOT NULL,
      amount REAL NOT NULL,
      ride_count INTEGER DEFAULT 1,
      timestamp TEXT NOT NULL,
      FOREIGN KEY (shift_id) REFERENCES shifts (id)
    );

    CREATE TABLE IF NOT EXISTS fuel_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      current_km INTEGER NOT NULL,
      liters REAL NOT NULL,
      total_paid REAL NOT NULL,
      price_per_liter REAL NOT NULL,
      fuel_type TEXT DEFAULT 'Gasolina',
      is_full_tank BOOLEAN DEFAULT 1
    );

    -- Expenses já nasce com is_personal (V2)
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      description TEXT,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      is_personal BOOLEAN DEFAULT 0 
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    -- Maintenance já nasce com notes (V2)
    CREATE TABLE IF NOT EXISTS maintenance_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      last_km INTEGER NOT NULL,
      interval_km INTEGER NOT NULL,
      notes TEXT DEFAULT '' 
    );

    CREATE TABLE IF NOT EXISTS fixed_costs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      annual_amount REAL NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS tracking_blackouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      days_of_week TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  // Auto-reparo de schema: cobre casos em que o db_version ficou inconsistente
  // com a estrutura real das tabelas (instalacoes antigas/atualizacoes interrompidas).
  await ensureColumnExists(db, 'rides', 'ride_count', "ALTER TABLE rides ADD COLUMN ride_count INTEGER DEFAULT 1;");
  await ensureColumnExists(db, 'shifts', 'total_breaks', "ALTER TABLE shifts ADD COLUMN total_breaks INTEGER DEFAULT 0;");
  await ensureColumnExists(db, 'expenses', 'is_personal', "ALTER TABLE expenses ADD COLUMN is_personal BOOLEAN DEFAULT 0;");
  await ensureColumnExists(db, 'maintenance_reminders', 'notes', "ALTER TABLE maintenance_reminders ADD COLUMN notes TEXT DEFAULT '';");
  await ensureColumnExists(db, 'shifts', 'status', "ALTER TABLE shifts ADD COLUMN status TEXT DEFAULT 'completed';");
  await ensureColumnExists(db, 'shifts', 'route_polyline', "ALTER TABLE shifts ADD COLUMN route_polyline TEXT;");
  await ensureColumnExists(db, 'shifts', 'car_function', "ALTER TABLE shifts ADD COLUMN car_function TEXT;");
  await ensureColumnExists(db, 'shifts', 'veiculo_id', "ALTER TABLE shifts ADD COLUMN veiculo_id INTEGER;");
  await ensureColumnExists(db, 'shifts', 'vehicle_id', "ALTER TABLE shifts ADD COLUMN vehicle_id INTEGER;");

  // Garante dados-base essenciais mesmo se o db_version estiver correto,
  // mas as tabelas estiverem parcialmente vazias por migracao/interrupcao.
  // Planos de manutenção passam a ser injetados por veículo (onboarding/garagem), não globalmente.
  await db.execAsync(`
    INSERT OR IGNORE INTO settings (key, value) VALUES ('meta_mensal', '4000');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('consumo_estimado', '10.0');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('custo_previsto', '0.30');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('recommendation_min_turns_window', '3');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('mei_enabled', '1');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('mei_tax_rate', '0.06');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('backup_last_exported_at', '');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('tracking_auto_enabled', '0');

    INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('IPVA', 0, 1);
    INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('Seguro', 0, 1);
    INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('Financiamento', 0, 1);
  `);

  // ============================================================
  // 2. VERIFICAÇÃO DE VERSÃO E DADOS INICIAIS 📊
  // ============================================================

  // Garante que a linha de versão existe (começa com 0 se não existir)
  await db.execAsync('INSERT OR IGNORE INTO db_version (id, version) VALUES (1, 0);');

  const result = await db.getFirstAsync<{ version: number }>('SELECT version FROM db_version WHERE id = 1');
  let currentVersion = result?.version ?? 0;

  logger.info({ context: 'Database.initialize', message: `Versão atual do banco: ${currentVersion}` });

  // --- MIGRAÇÃO PARA V1 (Dados Iniciais) ---
  if (currentVersion < 1) {
    logger.info({ context: 'Database.initialize', message: 'Aplicando dados iniciais (v1).' });

    await db.execAsync(`
      INSERT OR IGNORE INTO settings (key, value) VALUES ('meta_mensal', '4000');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('consumo_estimado', '10.0');
    `);

    // Atualiza versão para 1
    await db.runAsync('UPDATE db_version SET version = 1 WHERE id = 1');
    currentVersion = 1;
  }

  // --- MIGRAÇÃO PARA V2 (Novas Funcionalidades) ---
  if (currentVersion < 2) {
    logger.info({ context: 'Database.initialize', message: 'Aplicando melhorias de manutenção (v2).' });

    // Insere os lembretes padrão (se não existirem)
    await db.execAsync(`
      INSERT OR IGNORE INTO maintenance_reminders (id, title, last_km, interval_km) VALUES 
      (1, 'Troca de Óleo e Filtro', 0, 10000),
      (2, 'Rodízio de Pneus', 0, 10000),
      (3, 'Correia Dentada', 0, 50000);
    `);

    // Tenta adicionar colunas APENAS se o usuário veio de uma versão antiga
    // Se o usuário instalou agora, o CREATE TABLE lá em cima já criou as colunas,
    // então esses comandos vão falhar silenciosamente no catch (o que é o esperado).
    try {
      await db.execAsync("ALTER TABLE expenses ADD COLUMN is_personal BOOLEAN DEFAULT 0;");
    } catch (e) {
      // Ignora erro se a coluna já existir
    }

    try {
      await db.execAsync("ALTER TABLE maintenance_reminders ADD COLUMN notes TEXT DEFAULT '';");
    } catch (e) {
      // Ignora erro se a coluna já existir
    }

    // Atualiza versão para 2
    await db.runAsync('UPDATE db_version SET version = 2 WHERE id = 1');
    currentVersion = 2;
  }

  // --- MIGRAÇÃO PARA V3 (Onboarding, Nome, Custo Previsto) ---
  if (currentVersion < 3) {
    logger.info({ context: 'Database.initialize', message: 'Aplicando migração v3 (onboarding, custo previsto).' });

    await db.execAsync(`
      INSERT OR IGNORE INTO settings (key, value) VALUES ('custo_previsto', '0.30');
    `);

    const countShifts = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM shifts');
    if ((countShifts?.n ?? 0) > 0) {
      await db.runAsync(
        "INSERT OR REPLACE INTO settings (key, value) VALUES ('onboarding_completed', '1')"
      );
    }

    await db.runAsync('UPDATE db_version SET version = 3 WHERE id = 1');
    currentVersion = 3;
  }

  // --- MIGRACAO PARA V4 (custos fixos, MEI e backup) ---
  if (currentVersion < 4) {
    logger.info({ context: 'Database.initialize', message: 'Aplicando migração v4 (custos fixos, MEI e backup).' });

    await db.execAsync(`
      INSERT OR IGNORE INTO settings (key, value) VALUES ('mei_enabled', '1');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('mei_tax_rate', '0.06');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('backup_last_exported_at', '');

      INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('IPVA', 0, 1);
      INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('Seguro', 0, 1);
      INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('Financiamento', 0, 1);
    `);

    await db.runAsync('UPDATE db_version SET version = 4 WHERE id = 1');
    currentVersion = 4;
  }

  // --- MIGRACAO PARA V5 (confianca da recomendacao de horario) ---
  if (currentVersion < 5) {
    logger.info({ context: 'Database.initialize', message: 'Aplicando migração v5 (recommendation_min_turns_window).' });

    await db.execAsync(`
      INSERT OR IGNORE INTO settings (key, value) VALUES ('recommendation_min_turns_window', '3');
    `);

    await db.runAsync('UPDATE db_version SET version = 5 WHERE id = 1');
    currentVersion = 5;
  }

  // --- MIGRACAO PARA V6 (multi-veiculo e manutencoes adaptativas) ---
  await migrateToV6(db, currentVersion);
  currentVersion = Math.max(currentVersion, 6);

  // --- MIGRACAO PARA V7 (rastreamento de deslocamentos e janelas de bloqueio) ---
  await migrateToV7(db, currentVersion);
  currentVersion = Math.max(currentVersion, 7);

  // V8: distingue de forma persistente a origem da captura e o ciclo de vida.
  await migrateToV8(db, currentVersion);
  currentVersion = Math.max(currentVersion, 8);

  await migrateToV9(db, currentVersion);
  currentVersion = Math.max(currentVersion, 9);

  // V10: prepara retenção sem apagar informações GPS nesta atualização.
  await migrateTripRetentionV10(db, currentVersion);
  await migrateWorkActivityV11(db);
  await migrateEnergyV12(db);

  logger.info({ context: 'Database.initialize', message: 'Banco de dados pronto e verificado.' });
}

async function migrateToV6(db: SQLite.SQLiteDatabase, currentVersion: number) {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_type TEXT NOT NULL DEFAULT 'carros',
      car_function TEXT NOT NULL DEFAULT 'trabalho',
      car_fuel TEXT,
      car_model TEXT,
      car_plate TEXT,
      car_year TEXT,
      km_atual INTEGER NOT NULL DEFAULT 0,
      consumo_estimado REAL,
      work_platforms TEXT,
      created_at TEXT
    );
  `);

  await ensureColumnExists(db, 'shifts', 'veiculo_id', 'ALTER TABLE shifts ADD COLUMN veiculo_id INTEGER;');
  await ensureColumnExists(db, 'fuel_logs', 'veiculo_id', 'ALTER TABLE fuel_logs ADD COLUMN veiculo_id INTEGER;');
  await ensureColumnExists(db, 'expenses', 'veiculo_id', 'ALTER TABLE expenses ADD COLUMN veiculo_id INTEGER;');
  await ensureColumnExists(db, 'maintenance_reminders', 'veiculo_id', 'ALTER TABLE maintenance_reminders ADD COLUMN veiculo_id INTEGER;');
  await ensureColumnExists(db, 'maintenance_reminders', 'item_code', "ALTER TABLE maintenance_reminders ADD COLUMN item_code TEXT DEFAULT '';");
  await ensureColumnExists(db, 'maintenance_reminders', 'last_date', 'ALTER TABLE maintenance_reminders ADD COLUMN last_date TEXT;');
  await ensureColumnExists(db, 'maintenance_reminders', 'interval_days', 'ALTER TABLE maintenance_reminders ADD COLUMN interval_days INTEGER DEFAULT 0;');

  if (currentVersion >= 6) return;

  logger.info({ context: 'Database.initialize', message: 'Aplicando migração v6 (veículos e plano de manutenção).' });

  const vehicleCount = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM vehicles');
  if ((vehicleCount?.n ?? 0) === 0) {
    const settings = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
    const map = settings.reduce<Record<string, string>>((acc, row) => ({ ...acc, [row.key]: row.value }), {});
    const hasVehicleHint = Boolean(
      map.car_model || map.car_plate || map.km_atual || map.vehicle_type || map.onboarding_completed === '1'
    );

    if (hasVehicleHint) {
      const result = await db.runAsync(
        `INSERT INTO vehicles (
          vehicle_type, car_function, car_fuel, car_model, car_plate, car_year,
          km_atual, consumo_estimado, work_platforms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          map.vehicle_type || 'carros',
          map.car_function || 'trabalho',
          map.car_fuel || null,
          map.car_model || null,
          map.car_plate || null,
          map.car_year || null,
          parseInt(map.km_atual ?? '0', 10) || 0,
          parseFloat(map.consumo_estimado ?? '10') || 10,
          map.work_platforms || null,
          new Date().toISOString(),
        ]
      );
      const vehicleId = result.lastInsertRowId;
      await db.runAsync(
        'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
        ['active_vehicle_id', String(vehicleId)]
      );
      await db.runAsync('UPDATE shifts SET veiculo_id = ? WHERE veiculo_id IS NULL', [vehicleId]);
      await db.runAsync('UPDATE fuel_logs SET veiculo_id = ? WHERE veiculo_id IS NULL', [vehicleId]);
      await db.runAsync('UPDATE expenses SET veiculo_id = ? WHERE veiculo_id IS NULL', [vehicleId]);
      await db.runAsync('UPDATE maintenance_reminders SET veiculo_id = ? WHERE veiculo_id IS NULL', [vehicleId]);
    } else {
      await db.execAsync('DELETE FROM maintenance_reminders WHERE veiculo_id IS NULL;');
    }
  }

  const reminders = await db.getAllAsync<{ id: number; title: string; item_code: string | null }>(
    'SELECT id, title, item_code FROM maintenance_reminders'
  );
  const { inferItemCodeFromTitle, getMaintenancePlan } = await import('@/constants/maintenancePlans');
  for (const reminder of reminders) {
    if (reminder.item_code) continue;
    const code = inferItemCodeFromTitle(reminder.title);
    const vehicle = await db.getFirstAsync<{ vehicle_type: string; car_fuel: string | null }>(
      `SELECT v.vehicle_type, v.car_fuel
       FROM maintenance_reminders m
       LEFT JOIN vehicles v ON v.id = m.veiculo_id
       WHERE m.id = ?`,
      [reminder.id]
    );
    const plan = getMaintenancePlan(vehicle?.vehicle_type, vehicle?.car_fuel);
    const item = plan.find((entry) => entry.code === code);
    await db.runAsync(
      'UPDATE maintenance_reminders SET item_code = ?, interval_days = COALESCE(NULLIF(interval_days, 0), ?) WHERE id = ?',
      [code, item?.intervalDays ?? 0, reminder.id]
    );
  }

  await db.runAsync('UPDATE db_version SET version = 6 WHERE id = 1');
}

async function migrateToV7(db: SQLite.SQLiteDatabase, currentVersion: number) {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS tracking_blackouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      days_of_week TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO settings (key, value) VALUES ('tracking_auto_enabled', '0');
  `);

  await ensureColumnExists(db, 'shifts', 'status', "ALTER TABLE shifts ADD COLUMN status TEXT DEFAULT 'completed';");
  await ensureColumnExists(db, 'shifts', 'route_polyline', "ALTER TABLE shifts ADD COLUMN route_polyline TEXT;");
  await ensureColumnExists(db, 'shifts', 'car_function', "ALTER TABLE shifts ADD COLUMN car_function TEXT;");
  await ensureColumnExists(db, 'shifts', 'veiculo_id', "ALTER TABLE shifts ADD COLUMN veiculo_id INTEGER;");
  await ensureColumnExists(db, 'shifts', 'vehicle_id', "ALTER TABLE shifts ADD COLUMN vehicle_id INTEGER;");

  if (currentVersion >= 7) return;

  logger.info({ context: 'Database.initialize', message: 'Aplicando migração v7 (rastreamento e janelas de bloqueio).' });

  await db.runAsync("UPDATE shifts SET status = 'completed' WHERE status IS NULL;");
  await db.runAsync('UPDATE db_version SET version = 7 WHERE id = 1');
}

/**
 * Migração conservadora. Não tenta adivinhar o modo de viagens históricas:
 * apenas IDs ativos explicitamente registrados em settings são identificados.
 * Históricos sem procedência comprovada permanecem `legacy`.
 * A execução é idempotente, inclusive se um ALTER TABLE foi concluído antes
 * de uma interrupção do processo.
 */
async function migrateToV8(db: SQLite.SQLiteDatabase, currentVersion: number) {
  await ensureColumnExists(db, 'shifts', 'capture_mode',
    "ALTER TABLE shifts ADD COLUMN capture_mode TEXT NOT NULL DEFAULT 'legacy';");
  await ensureColumnExists(db, 'shifts', 'session_kind',
    "ALTER TABLE shifts ADD COLUMN session_kind TEXT NOT NULL DEFAULT 'trip';");
  await ensureColumnExists(db, 'shifts', 'lifecycle_state',
    'ALTER TABLE shifts ADD COLUMN lifecycle_state TEXT;');

  if (currentVersion >= 8) return;

  logger.info({ context: 'Database.initialize', message: 'Aplicando migração v8 (identidade e estados das viagens).' });
  await db.withExclusiveTransactionAsync(async (txn) => {
    // Somente a viagem apontada explicitamente pela chave de rastreamento
    // automático recebe a identidade `automatic` durante a migração.
    await txn.runAsync(`
      UPDATE shifts SET capture_mode = 'automatic', session_kind = 'trip'
      WHERE end_time IS NULL AND status = 'pending'
        AND id = (SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'ghost_active_shift_id')
    `);
    await txn.runAsync(`
      UPDATE shifts SET capture_mode = 'manual', session_kind = 'trip'
      WHERE end_time IS NULL AND status = 'pending'
        AND capture_mode = 'legacy'
        AND id = (SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'manual_active_shift_id')
    `);
    // Na v7, turnos de trabalho manuais eram abertos como completed
    // sem end_time. Não confundir com viagem automática de passeio.
    await txn.runAsync(`
      UPDATE shifts SET capture_mode = 'manual', session_kind = 'work_shift'
      WHERE end_time IS NULL AND (status IS NULL OR status = 'completed')
        AND capture_mode = 'legacy'
    `);
    await txn.runAsync(`
      UPDATE shifts SET lifecycle_state = CASE
        WHEN status = 'discarded' THEN 'discarded'
        WHEN end_time IS NULL THEN 'recording'
        WHEN status = 'pending' THEN 'pending_review'
        ELSE 'completed'
      END
      WHERE lifecycle_state IS NULL
    `);
    await txn.runAsync('UPDATE db_version SET version = 8 WHERE id = 1');
  });
}

/**
 * V9: lixeira recuperável. Descartes antigos não recebem prazo: nunca apagar
 * automaticamente registros anteriores que não têm metadata de recuperação.
 */
async function migrateToV9(db: SQLite.SQLiteDatabase, currentVersion: number) {
  await ensureColumnExists(db, 'shifts', 'deleted_at', 'ALTER TABLE shifts ADD COLUMN deleted_at TEXT;');
  await ensureColumnExists(db, 'shifts', 'trash_expires_at', 'ALTER TABLE shifts ADD COLUMN trash_expires_at TEXT;');
  await ensureColumnExists(db, 'shifts', 'restore_lifecycle_state', 'ALTER TABLE shifts ADD COLUMN restore_lifecycle_state TEXT;');
  await ensureColumnExists(db, 'shifts', 'restore_status', 'ALTER TABLE shifts ADD COLUMN restore_status TEXT;');
  await db.execAsync('CREATE INDEX IF NOT EXISTS idx_shifts_trash_expires ON shifts(trash_expires_at);');
  if (currentVersion < 9) {
    await db.runAsync('UPDATE db_version SET version = 9 WHERE id = 1');
  }
}

async function migrateEnergyV12(db: SQLite.SQLiteDatabase) {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS energy_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      veiculo_id INTEGER NOT NULL REFERENCES vehicles(id),
      date TEXT NOT NULL, current_km INTEGER NOT NULL CHECK(current_km >= 0),
      source TEXT NOT NULL CHECK(source IN ('Gasolina','Etanol','Diesel','GNV','Eletricidade')),
      quantity REAL NOT NULL CHECK(quantity > 0), total_paid REAL CHECK(total_paid >= 0),
      charging_site TEXT, is_full_tank INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_energy_vehicle_km ON energy_logs(veiculo_id,current_km);
    CREATE VIEW IF NOT EXISTS energy_history AS
      SELECT id, veiculo_id, date, current_km, NULL AS source, liters AS quantity,
        total_paid, NULL AS charging_site, is_full_tank FROM fuel_logs
      UNION ALL
      SELECT -id, veiculo_id, date, current_km, source, quantity, total_paid, charging_site, is_full_tank FROM energy_logs;
    UPDATE db_version SET version = 12 WHERE id = 1 AND version < 12;
  `);
}

async function migrateWorkActivityV11(db: SQLite.SQLiteDatabase) {
  await ensureColumnExists(db, 'shifts', 'work_activity', 'ALTER TABLE shifts ADD COLUMN work_activity TEXT;');
  await db.runAsync('UPDATE db_version SET version = 11 WHERE id = 1 AND version < 11');
}

/** Importações de backup V4-V6 restauram linhas sem os metadados V8. */
export async function reconcileTrackingSessionsAfterBackupRestore(): Promise<void> {
  const db = await getDatabase();
  await migrateToV7(db, 6);
  await migrateToV8(db, 7);
  await migrateToV9(db, 8);
  await migrateTripRetentionV10(db, 9);
  await migrateWorkActivityV11(db);
  await migrateEnergyV12(db);
}
