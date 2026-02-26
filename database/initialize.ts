import * as SQLite from 'expo-sqlite';

const DB_NAME = 'uberlucrativo.db';
const LATEST_DB_VERSION = 2;

export async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync(DB_NAME);

  // 🔒 Garante tabela de versão consistente (sempre 1 linha fixa id=1)
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS db_version (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      version INTEGER NOT NULL
    );
  `);

  await db.execAsync(`
    INSERT OR IGNORE INTO db_version (id, version) VALUES (1, 0);
  `);

  const result = await db.getFirstAsync<{ version: number }>(
    'SELECT version FROM db_version WHERE id = 1'
  );

  let currentVersion = result?.version ?? 0;

  console.log(`📊 Versão atual do Banco: ${currentVersion}`);

  // 🚀 Executa migrações sequenciais
  while (currentVersion < LATEST_DB_VERSION) {
    const nextVersion = currentVersion + 1;

    console.log(`🛠️ Migrando para v${nextVersion}...`);

    await db.execAsync('BEGIN TRANSACTION;');

    try {
      switch (nextVersion) {

        // ======================
        // 🧱 VERSÃO 1
        // ======================
        case 1:
          await db.execAsync(`
            PRAGMA journal_mode = WAL;

            CREATE TABLE IF NOT EXISTS shifts (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              start_time TEXT NOT NULL,
              end_time TEXT,
              start_km INTEGER NOT NULL,
              end_km INTEGER,
              total_breaks INTEGER DEFAULT 0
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

            INSERT OR IGNORE INTO settings (key, value) VALUES 
              ('meta_mensal', '3000'),
              ('consumo_estimado', '10.0');
          `);
          break;

        // ======================
        // 🔧 VERSÃO 2
        // ======================
        case 2:
          await db.execAsync(`
            CREATE TABLE IF NOT EXISTS maintenance_reminders (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              title TEXT NOT NULL,
              last_km INTEGER NOT NULL,
              interval_km INTEGER NOT NULL,
              notes TEXT DEFAULT ''
            );

            INSERT OR IGNORE INTO maintenance_reminders (id, title, last_km, interval_km, notes) VALUES 
              (1, 'Troca de Óleo e Filtro', 0, 10000, ''),
              (2, 'Rodízio de Pneus', 0, 10000, ''),
              (3, 'Correia Dentada', 0, 50000, '');
          `);
          break;

        default:
          throw new Error(`Migração desconhecida para versão ${nextVersion}`);
      }

      // 🔁 Atualiza versão dentro da transação
      await db.runAsync(
        'UPDATE db_version SET version = ? WHERE id = 1',
        [nextVersion]
      );

      await db.execAsync('COMMIT;');

      currentVersion = nextVersion;

      console.log(`✅ Migração v${nextVersion} concluída`);

    } catch (error) {
      await db.execAsync('ROLLBACK;');
      console.error(`❌ Erro na migração v${nextVersion}:`, error);
      throw error;
    }
  }

  console.log('🚀 Banco inicializado e totalmente atualizado!');
}