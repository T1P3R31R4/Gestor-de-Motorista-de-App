import type * as SQLite from 'expo-sqlite';
import { getDatabase } from './connection';
import {
  stripRawRouteFields, tripRetentionDeadlines, isValidTripRetentionPreferences,
  parseTripRetentionPreferences, type TripRetentionPreferences,
} from '@/utils/tripRetentionRules';

export interface TripRetentionPreview {
  archivedTrips: number;
  rawDue: number;
  routeDue: number;
  eligibleAfterClassification: number;
}

/**
 * V10 é uma migração não destrutiva: o legado começa a contar os prazos agora,
 * pois a E5C não guardava a data real da classificação.
 */
export async function migrateTripRetentionV10(db: SQLite.SQLiteDatabase, version: number): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS trip_gps_retention (
      shift_id INTEGER PRIMARY KEY,
      classified_at TEXT NOT NULL,
      raw_expires_at TEXT NOT NULL,
      route_expires_at TEXT NOT NULL,
      raw_gps_json TEXT,
      source_kind TEXT NOT NULL DEFAULT 'classified',
      raw_purged_at TEXT,
      route_purged_at TEXT,
      FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_trip_retention_raw ON trip_gps_retention(raw_expires_at);
    CREATE INDEX IF NOT EXISTS idx_trip_retention_route ON trip_gps_retention(route_expires_at);
  `);
  if (version >= 10) return;
  const now = new Date().toISOString();
  const { rawExpiresAt, routeExpiresAt } = tripRetentionDeadlines(now);
  await db.withExclusiveTransactionAsync(async (txn) => {
    // Não retroagir vencimento para um evento antigo sem data de classificação confiável.
    // Não arquivar turnos de trabalho, viagens pendentes ou descartadas.
    await txn.runAsync(`
      INSERT OR IGNORE INTO trip_gps_retention
        (shift_id, classified_at, raw_expires_at, route_expires_at, raw_gps_json, source_kind)
      SELECT id, ?, ?, ?, route_polyline, 'legacy_migration'
      FROM shifts
      WHERE session_kind = 'trip' AND lifecycle_state = 'completed'
        AND end_time IS NOT NULL AND route_polyline IS NOT NULL
    `, [now, rawExpiresAt, routeExpiresAt]);
    await txn.runAsync('UPDATE db_version SET version = 10 WHERE id = 1');
  });
}

/** Preferências locais; alterá-las afeta APENAS futuras classificações. */
export async function getTripRetentionPreferences(): Promise<TripRetentionPreferences> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM settings WHERE key IN ('gps_raw_retention_days', 'gps_route_retention_months')"
  );
  const options = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return parseTripRetentionPreferences(options.gps_raw_retention_days, options.gps_route_retention_months);
}

export async function saveTripRetentionPreferences(preferences: TripRetentionPreferences): Promise<void> {
  if (!isValidTripRetentionPreferences(preferences)) throw new Error('Prazo de retenção não permitido.');
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('gps_raw_retention_days', ?)", [String(preferences.rawDays)]);
    await txn.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('gps_route_retention_months', ?)", [String(preferences.routeMonths)]);
  });
}

/** Registra o marco de classificação. Chamadas repetidas não prorrogam prazos. */
export async function registerCompletedTripRetention(shiftId: number): Promise<void> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ route_polyline: string | null }>(
    `SELECT route_polyline FROM shifts WHERE id = ? AND session_kind = 'trip'
      AND lifecycle_state = 'completed' AND end_time IS NOT NULL`, [shiftId]);
  if (!row?.route_polyline) return;
  const now = new Date().toISOString();
  const preferences = await getTripRetentionPreferences();
  const { rawExpiresAt, routeExpiresAt } = tripRetentionDeadlines(now, preferences);
  await db.runAsync(`
    INSERT OR IGNORE INTO trip_gps_retention
      (shift_id, classified_at, raw_expires_at, route_expires_at, raw_gps_json, source_kind)
    VALUES (?, ?, ?, ?, ?, 'classified')
  `, [shiftId, now, rawExpiresAt, routeExpiresAt, row.route_polyline]);
}

/** Consulta somente; seguro para mostrar no app antes da ativação da limpeza. */
export async function previewTripRetention(nowIso = new Date().toISOString()): Promise<TripRetentionPreview> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<TripRetentionPreview>(`
    SELECT
      COUNT(*) AS archivedTrips,
      SUM(CASE WHEN raw_purged_at IS NULL AND raw_expires_at <= ? THEN 1 ELSE 0 END) AS rawDue,
      SUM(CASE WHEN route_purged_at IS NULL AND route_expires_at <= ? THEN 1 ELSE 0 END) AS routeDue,
      SUM(CASE WHEN source_kind = 'classified' THEN 1 ELSE 0 END) AS eligibleAfterClassification
    FROM trip_gps_retention`, [nowIso, nowIso]);
  return {
    archivedTrips: row?.archivedTrips ?? 0,
    rawDue: row?.rawDue ?? 0,
    routeDue: row?.routeDue ?? 0,
    eligibleAfterClassification: row?.eligibleAfterClassification ?? 0,
  };
}

/**
 * Motor pronto para a interface E6.2. Não é executado em inicialização, nem
 * em background, e exige autorização explícita. As operações de cada viagem
 * são atômicas e só afetam localização, nunca hodômetro/financeiro.
 */
export async function purgeTripLocationData(options: { userConfirmed: true; nowIso?: string; limit?: number }): Promise<{ rawPurged: number; routesPurged: number }> {
  if (!options || options.userConfirmed !== true) throw new Error('Confirmação necessária para a limpeza dos dados de localização.');
  const now = options.nowIso ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(now))) throw new Error('Data de execução inválida.');
  const limit = Math.max(1, Math.min(100, Math.trunc(options.limit ?? 50)));
  const db = await getDatabase();
  let rawPurged = 0;
  let routesPurged = 0;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const due = await txn.getAllAsync<{
      shift_id: number;
      route_polyline: string | null;
      raw_expires_at: string;
      route_expires_at: string;
      raw_purged_at: string | null;
      route_purged_at: string | null;
    }>(`
      SELECT r.shift_id, s.route_polyline, r.raw_expires_at, r.route_expires_at,
             r.raw_purged_at, r.route_purged_at
      FROM trip_gps_retention r JOIN shifts s ON s.id = r.shift_id
      WHERE s.lifecycle_state = 'completed' AND s.session_kind = 'trip'
        AND ((r.raw_purged_at IS NULL AND r.raw_expires_at <= ?)
          OR (r.route_purged_at IS NULL AND r.route_expires_at <= ?))
      ORDER BY r.classified_at ASC LIMIT ?`, [now, now, limit]);
    for (const r of due) {
      if (!r.route_purged_at && r.route_expires_at <= now) {
        await txn.runAsync('UPDATE shifts SET route_polyline = NULL WHERE id = ? AND lifecycle_state = ?', [r.shift_id, 'completed']);
        await txn.runAsync(`UPDATE trip_gps_retention
          SET raw_gps_json = NULL, raw_purged_at = COALESCE(raw_purged_at, ?), route_purged_at = ?
          WHERE shift_id = ?`, [now, now, r.shift_id]);
        routesPurged++;
        if (!r.raw_purged_at) rawPurged++;
      } else if (!r.raw_purged_at && r.raw_expires_at <= now) {
        // Se não for possível converter o JSON, não apagar os dados:
        // revisão manual evita perda irreversível de uma rota possivelmente útil.
        const cleaned = stripRawRouteFields(r.route_polyline);
        if (!cleaned) continue;
        await txn.runAsync("UPDATE shifts SET route_polyline = ? WHERE id = ? AND lifecycle_state = 'completed'", [cleaned, r.shift_id]);
        await txn.runAsync('UPDATE trip_gps_retention SET raw_gps_json = NULL, raw_purged_at = ? WHERE shift_id = ?', [now, r.shift_id]);
        rawPurged++;
      }
    }
  });
  return { rawPurged, routesPurged };
}
