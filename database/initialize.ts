import * as SQLite from 'expo-sqlite';

export async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    -- TABELAS (Estrutura Base)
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
      is_personal BOOLEAN DEFAULT 0  -- Nova Coluna: 0=Empresa, 1=Pessoal
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS maintenance_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      last_km INTEGER NOT NULL,
      interval_km INTEGER NOT NULL,
      notes TEXT DEFAULT '' -- Nova Coluna: Marca do óleo, modelo da peça, etc.
    );

    -- Insere configurações padrão
    INSERT OR IGNORE INTO settings (key, value) VALUES ('meta_mensal', '3000');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('consumo_estimado', '10.0');

    -- Insere lembretes padrão
    INSERT OR IGNORE INTO maintenance_reminders (id, title, last_km, interval_km) VALUES 
    (1, 'Troca de Óleo e Filtro', 0, 10000),
    (2, 'Rodízio de Pneus', 0, 10000),
    (3, 'Correia Dentada', 0, 50000);
  `);

  // --- MIGRAÇÃO DE DADOS (Para não perder o que você já tem) ---
  // Tenta adicionar as colunas novas caso o banco já exista sem elas
  try {
    await db.execAsync("ALTER TABLE expenses ADD COLUMN is_personal BOOLEAN DEFAULT 0;");
  } catch (e) { /* Coluna já existe, ignora */ }

  try {
    await db.execAsync("ALTER TABLE maintenance_reminders ADD COLUMN notes TEXT DEFAULT '';");
  } catch (e) { /* Coluna já existe, ignora */ }

  console.log("⚙️ Banco de Dados Atualizado (v2)!");
}