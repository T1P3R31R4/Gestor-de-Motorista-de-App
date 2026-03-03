import * as SQLite from 'expo-sqlite';

export async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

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
    console.log("⚠️ Tabela db_version antiga detectada. Recriando...");
    await db.execAsync('DROP TABLE IF EXISTS db_version;');
  }

  // ============================================================
  // 1. GARANTIA DE ESTRUTURA (AGORA VAI FUNCIONAR)
  // ============================================================

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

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
  `);

  // ============================================================
  // 2. VERIFICAÇÃO DE VERSÃO E DADOS INICIAIS 📊
  // ============================================================

  // Garante que a linha de versão existe (começa com 0 se não existir)
  await db.execAsync('INSERT OR IGNORE INTO db_version (id, version) VALUES (1, 0);');

  const result = await db.getFirstAsync<{ version: number }>('SELECT version FROM db_version WHERE id = 1');
  let currentVersion = result?.version ?? 0;

  console.log(`📊 Versão Atual do Banco: ${currentVersion}`);

  // --- MIGRAÇÃO PARA V1 (Dados Iniciais) ---
  if (currentVersion < 1) {
    console.log("🛠️ Aplicando dados iniciais (v1)...");

    await db.execAsync(`
      INSERT OR IGNORE INTO settings (key, value) VALUES ('meta_mensal', '3000');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('consumo_estimado', '10.0');
    `);

    // Atualiza versão para 1
    await db.runAsync('UPDATE db_version SET version = 1 WHERE id = 1');
    currentVersion = 1;
  }

  // --- MIGRAÇÃO PARA V2 (Novas Funcionalidades) ---
  if (currentVersion < 2) {
    console.log("🛠️ Aplicando melhorias de Manutenção (v2)...");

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
    console.log("🛠️ Aplicando migração V3 (onboarding, custo previsto)...");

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

  console.log("✅ Banco de Dados Pronto e Verificado!");
}