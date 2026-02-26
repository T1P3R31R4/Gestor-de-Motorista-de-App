import * as SQLite from 'expo-sqlite';

export async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

  // 1. Cria a tabela de controle de versão (se não existir)
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS db_version (
      version INTEGER PRIMARY KEY
    );
  `);

  // 2. Verifica a versão atual
  const result = await db.getFirstAsync<{ version: number }>('SELECT version FROM db_version');
  let currentVersion = result ? result.version : 0;

  console.log(`📊 Versão atual do Banco: ${currentVersion}`);

  // --- VERSÃO 1: Estrutura Inicial ---
  if (currentVersion < 1) {
    console.log("🛠️ Migrando para v1...");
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
        date TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      INSERT OR IGNORE INTO settings (key, value) VALUES ('meta_mensal', '3000');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('consumo_estimado', '10.0');
    `);

    // Atualiza versão
    await db.runAsync('INSERT OR REPLACE INTO db_version (version) VALUES (1)');
    currentVersion = 1;
  }

  // --- VERSÃO 2: Adiciona Manutenção e Colunas Novas ---
  if (currentVersion < 2) {
    console.log("🛠️ Migrando para v2...");

    // Adiciona tabela de manutenção
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS maintenance_reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        last_km INTEGER NOT NULL,
        interval_km INTEGER NOT NULL,
        notes TEXT DEFAULT '' 
      );

      INSERT OR IGNORE INTO maintenance_reminders (id, title, last_km, interval_km) VALUES 
      (1, 'Troca de Óleo e Filtro', 0, 10000),
      (2, 'Rodízio de Pneus', 0, 10000),
      (3, 'Correia Dentada', 0, 50000);
    `);

    // Tenta adicionar colunas novas em tabelas existentes
    // Usamos try/catch porque se a coluna já existir (em alguns casos raros), o SQL pode dar erro
    try {
      await db.execAsync("ALTER TABLE expenses ADD COLUMN is_personal BOOLEAN DEFAULT 0;");
    } catch (e) { console.log("Nota: Coluna is_personal já existia ou erro ao criar."); }

    try {
      await db.execAsync("ALTER TABLE maintenance_reminders ADD COLUMN notes TEXT DEFAULT '';");
    } catch (e) { console.log("Nota: Coluna notes já existia ou erro ao criar."); }

    // Atualiza versão
    await db.runAsync('UPDATE db_version SET version = 2');
    currentVersion = 2;
  }

  console.log("✅ Banco de Dados Inicializado e Atualizado!");
}