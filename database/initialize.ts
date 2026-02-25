import * as SQLite from 'expo-sqlite';

export async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    -- TABELAS JÁ EXISTENTES (Mantidas)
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

    -- 👇 NOVA TABELA: Lembretes de Manutenção
    CREATE TABLE IF NOT EXISTS maintenance_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,       -- Ex: Troca de Óleo
      last_km INTEGER NOT NULL,  -- Ex: Fiz com 50.000
      interval_km INTEGER NOT NULL -- Ex: Fazer a cada 10.000
    );

    -- Insere configurações padrão
    INSERT OR IGNORE INTO settings (key, value) VALUES ('meta_mensal', '3000');
    INSERT OR IGNORE INTO settings (key, value) VALUES ('consumo_estimado', '10.0');

    -- Insere lembretes padrão se a tabela estiver vazia
    INSERT OR IGNORE INTO maintenance_reminders (id, title, last_km, interval_km) VALUES 
    (1, 'Troca de Óleo e Filtro', 0, 10000),
    (2, 'Rodízio de Pneus', 0, 10000),
    (3, 'Correia Dentada', 0, 50000);
  `);

  console.log("⚙️ Banco de Dados Atualizado com Manutenção!");
}