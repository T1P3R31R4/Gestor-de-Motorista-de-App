import { offerCost, type OfferCost } from '@/utils/offerSignal';
import { energyEstimate, type Energy, type EnergyRow } from '@/utils/vehicleEnergy';
import { summarizeFinancialShifts, type FinancialShiftRow, type ShiftSummary } from '@/utils/financialShifts';
export type { ShiftSummary } from '@/utils/financialShifts';
import { WORK_ACTIVITIES_KEY, readWorkActivities } from '@/utils/workActivities';
import {
  getMaintenancePlan,
  inferItemCodeFromTitle,
  type FuncaoVeiculo,
  type TipoVeiculoFipe,
} from '@/constants/maintenancePlans';
import {
  BACKUP_VERSION,
  DatabaseBackup,
  TABLE_NAMES,
  validateBackupOrThrow,
} from '@/utils/backupValidation';
import { lastKmForUnknownHistory } from '@/utils/maintenanceForecast';
import { type TrackedRoutePoint } from '@/utils/trackingRoute';
import { mergeGpsRoute } from '@/utils/gpsTrackEngine';
import { assessAutomaticTripStop } from '@/utils/automaticTripRules';
import type { VehicleActivityEvent } from '@/utils/activityRecognitionRules';
import { trashEligibility, trashPeriod, restorationState } from '@/utils/tripTrashRules';
import { lifecycleForStatusChange, type CaptureMode, type SessionKind, type LifecycleState } from '@/utils/trackingSession';
import * as SQLite from 'expo-sqlite';
import { getDatabase } from './connection';
import { registerCompletedTripRetention } from './tripRetention';

// =============================================================================
// TIPOS
// =============================================================================

export interface SettingsRow {
  key: string;
  value: string;
}

export interface SettingsMap {
  [key: string]: string;
}

export interface VehicleSettings {
  car_model?: string;
  vehicle_type?: string;
  carFuel?: string;
  carFunction?: string;
  car_plate?: string;
  car_year?: string;
  workPlatforms?: string;
}

export interface VehicleRow {
  id: number;
  vehicle_type: TipoVeiculoFipe | string;
  car_function: FuncaoVeiculo | string;
  car_fuel: string | null;
  car_model: string | null;
  car_plate: string | null;
  car_year: string | null;
  km_atual: number;
  consumo_estimado: number | null;
  work_platforms: string | null;
  created_at: string | null;
}

export interface CreateVehicleInput {
  vehicleType: string;
  carFunction: FuncaoVeiculo | string;
  carFuel?: string;
  carModel?: string;
  carPlate?: string;
  carYear?: string;
  kmAtual: number;
  consumoEstimado?: number;
  workPlatforms?: string;
  maintenanceLastKm?: Record<string, number>;
  seedUnknownHistory?: boolean;
}

export interface DashboardData {
  turnoAbertoId: number | null;
  kmAtual: number;
  consumoMedio: number;
  consumoEstimado: number;
  precoGasolinaMedio: number;
  energyCostKm: number | null;
  offerOperatingCost: OfferCost | null;
  partialEnergyPrice: boolean;
  metaMensal: number;
  faturamento: number;
  lucroOperacional: number;
  gastosCarro: number;
  gastosPessoais: number;
  saldoCaixa: number;
  horasTrabalhadasMes: string;
  horasTrabalhadasHoje: string;
  horasTrabalhadasHojeDecimal: number;
  mediaReceitaHoraMes: number;
  mediaCustoHoraMes: number;
  mediaLucroHoraMes: number;
  custoPrevisto: number;
  reservaCustosFixosDia: number;
  meiDasEstimadoMes: number;
  backupLastExportedAt: string;
  comparativoTurnos: {
    melhorTurnoReceitaHora: 'Dia' | 'Noite' | 'Empate';
    melhorTurnoLucroHora: 'Dia' | 'Noite' | 'Empate';
    dia: {
      turnos: number;
      horas: number;
      receitaHora: number;
      custoHora: number;
      lucroHora: number;
    };
    noite: {
      turnos: number;
      horas: number;
      receitaHora: number;
      custoHora: number;
      lucroHora: number;
    };
    insight: string;
  };
  recomendacaoHorario30Dias: {
    janela: string;
    turnos: number;
    horas: number;
    receitaHora: number;
    custoHora: number;
    lucroHora: number;
    ganhoVsMedia: number;
    insight: string;
  };
}

export interface FixedCostRow {
  id: number;
  name: string;
  annual_amount: number;
  enabled: number;
}

export interface HeatmapInsight {
  bestWindow: string;
  worstWindow: string;
  bestAvgPerHour: number;
  worstAvgPerHour: number;
  insightText: string;
}

export interface ShiftRow {
  work_activity?: string | null;
  id: number;
  start_time: string;
  end_time: string | null;
  start_km: number;
  end_km: number | null;
  total_breaks: number;
  veiculo_id: number | null;
  status: 'completed' | 'pending' | 'discarded';
  /** Origem imutável da gravação; legacy = registro anterior à migração v8. */
  capture_mode: CaptureMode;
  session_kind: SessionKind;
  lifecycle_state: LifecycleState;
  route_polyline: string | null;
  car_function: string | null;
  deleted_at: string | null;
  trash_expires_at: string | null;
  restore_lifecycle_state: string | null;
  restore_status: string | null;
}

export interface TrackingBlackout {
  id: number;
  start_time: string;
  end_time: string;
  days_of_week: number[];
  enabled: boolean;
  created_at: string;
}

export interface TrackingBlackoutInput {
  start_time: string;
  end_time: string;
  days_of_week: number[];
  enabled?: boolean;
}

export interface ExpenseRow {
  id: number;
  category: string;
  description: string | null;
  amount: number;
  date: string;
  is_personal: number;
}

/** Formato para lista unificada do extrato financeiro */
export interface ExpenseForExtract {
  id: number;
  date: string;
  amount: number;
  description: string;
  details: string | null;
  is_personal: number;
}

export interface FuelLogSummary {
  price_pending: number;
  id: number;
  date: string;
  amount: number;
  description: string;
  details: string;
}

export interface CloseShiftRideInput {
  platform: string;
  amount: number;
  rideCount: number;
}

export interface PlatformTotal {
  platform: string;
  total: number;
}

export interface FinancialMonthData {
  shifts: ShiftSummary[];
  expenses: ExpenseForExtract[];
  fuelLogs: FuelLogSummary[];
  platformTotals: PlatformTotal[];
}

export interface MaintenanceReminder {
  id: number;
  title: string;
  last_km: number;
  interval_km: number;
  notes: string;
  veiculo_id?: number | null;
  item_code?: string | null;
  last_date?: string | null;
  interval_days?: number | null;
}

/** Métrica diária para gráficos de lucratividade */
export interface MetricaDiaria {
  date: string;
  dia: number;
  receita: number;
  gastosCarro: number;
  gastosPessoais: number;
  lucroOperacional: number;
  saldoCaixa: number;
}

/** Métrica mensal para visão de múltiplos meses */
export interface MetricaMensal {
  mes: string;
  mesFormatado: string;
  receita: number;
  gastosCarro: number;
  gastosPessoais: number;
  lucroOperacional: number;
  saldoCaixa: number;
}

/** Dados completos para a tela de Lucratividade */
export interface LucratividadeData {
  metricasPorDia: MetricaDiaria[];
  metricasPorMes: MetricaMensal[];
  resumoMes: {
    receita: number;
    gastosCarro: number;
    gastosPessoais: number;
    lucroOperacional: number;
    saldoCaixa: number;
  };
}

// =============================================================================
// HELPERS
// =============================================================================

async function getDb() {
  return getDatabase();
}

// A marca em settings acompanha o backup V7 e preserva o ID do veículo no histórico.
const availableVehicle = "NOT EXISTS (SELECT 1 FROM settings WHERE key = 'garage_removed_' || vehicles.id)";
const preferredVehicle = "ORDER BY (id = COALESCE((SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'active_vehicle_id'), -1)) DESC, id LIMIT 1";

async function resolveVehicleId(explicit?: number | null): Promise<number | null> {
  if (explicit != null && Number.isFinite(explicit)) return explicit;
  const db = await getDb();
  const first = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM vehicles WHERE ${availableVehicle} ${preferredVehicle}`);
  return first?.id ?? null;
}

export async function bumpVehicleOdometer(veiculoId: number, km: number): Promise<void> {
  if (!Number.isFinite(km) || km <= 0) return;
  const db = await getDb();
  await db.runAsync(
    'UPDATE vehicles SET km_atual = CASE WHEN km_atual < ? THEN ? ELSE km_atual END WHERE id = ?',
    [km, km, veiculoId]
  );
}

export async function computeVehicleOdometer(veiculoId: number): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ max_km: number | null }>(
    `SELECT MAX(km) as max_km FROM (
       SELECT km_atual as km FROM vehicles WHERE id = ?
       UNION ALL SELECT start_km FROM shifts WHERE veiculo_id = ?
       UNION ALL SELECT COALESCE(end_km, 0) FROM shifts WHERE veiculo_id = ?
       UNION ALL SELECT current_km FROM energy_history WHERE veiculo_id = ?
     )`,
    [veiculoId, veiculoId, veiculoId, veiculoId]
  );
  return row?.max_km ?? 0;
}

export async function estimateDailyKm(veiculoId: number, carFunction?: string | null): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ km: number | null; dias: number | null }>(
    `SELECT
       SUM(CASE WHEN COALESCE(end_km, start_km) > start_km THEN COALESCE(end_km, start_km) - start_km ELSE 0 END) as km,
       COUNT(*) as dias
     FROM shifts
     WHERE veiculo_id = ? AND lifecycle_state <> 'discarded'
       AND end_time IS NOT NULL
       AND datetime(start_time, 'localtime') >= datetime('now', 'localtime', '-30 day')`,
    [veiculoId]
  );
  if (row?.km && row.dias && row.dias > 0) {
    return Math.max(10, row.km / row.dias);
  }
  return carFunction === 'passeio' ? 30 : 80;
}

export async function listVehicles(includeRemoved = false): Promise<VehicleRow[]> {
  const db = await getDb();
  return db.getAllAsync<VehicleRow>(`SELECT * FROM vehicles ${includeRemoved ? '' : 'WHERE ' + availableVehicle} ORDER BY id ASC`);
}

export async function getVehicleById(id: number): Promise<VehicleRow | null> {
  const db = await getDb();
  return (await db.getFirstAsync<VehicleRow>('SELECT * FROM vehicles WHERE id = ?', [id])) ?? null;
}

export async function getActiveVehicle(): Promise<VehicleRow | null> {
  const id = await resolveVehicleId();
  if (id == null) return null;
  const vehicle = await getVehicleById(id);
  if (vehicle) return vehicle;
  const vehicles = await listVehicles();
  return vehicles[0] ?? null;
}

export async function setActiveVehicle(id: number): Promise<void> {
  const db = await getDb();
  const result = await db.runAsync(
    `INSERT OR REPLACE INTO settings (key, value)
     SELECT 'active_vehicle_id', CAST(id AS TEXT) FROM vehicles WHERE id = ? AND ${availableVehicle}`, [id]);
  if (!result.changes) throw new Error('Veículo indisponível na garagem.');
}

export async function removeGarageVehicle(id: number): Promise<void> {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const open = await txn.getFirstAsync<{ id: number }>(
      `SELECT id FROM shifts WHERE end_time IS NULL AND lifecycle_state = 'recording'
       AND (veiculo_id = ? OR vehicle_id = ?) LIMIT 1`, [id, id]);
    if (open) throw new Error('Finalize o turno ou deslocamento deste veículo antes de excluí-lo.');
    await txn.runAsync(
      "INSERT OR IGNORE INTO settings (key, value) SELECT 'garage_removed_' || id, '1' FROM vehicles WHERE id = ?", [id]);
    const next = await txn.getFirstAsync<{ id: number }>(
      `SELECT id FROM vehicles WHERE ${availableVehicle} ${preferredVehicle}`);
    if (next) {
      await txn.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('active_vehicle_id', ?)", [String(next.id)]);
    } else {
      await txn.runAsync("DELETE FROM settings WHERE key = 'active_vehicle_id'");
    }
  });
}

export async function seedMaintenancePlanForVehicle(
  veiculoId: number,
  vehicleType: string,
  carFuel: string | null | undefined,
  opts?: { lastKmByCode?: Record<string, number>; kmAtual?: number; seedUnknownHistory?: boolean }
): Promise<void> {
  const db = await getDb();
  const plan = getMaintenancePlan(vehicleType, carFuel);
  const kmAtual = opts?.kmAtual ?? 0;
  const today = new Date().toISOString().slice(0, 10);

  for (const item of plan) {
    const existing = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM maintenance_reminders WHERE veiculo_id = ? AND item_code = ?',
      [veiculoId, item.code]
    );
    if (existing?.id) continue;

    let lastKm = opts?.lastKmByCode?.[item.code];
    if (lastKm == null && opts?.seedUnknownHistory) {
      lastKm = lastKmForUnknownHistory(kmAtual, item.intervalKm);
    }
    if (lastKm == null) lastKm = 0;

    await db.runAsync(
      `INSERT INTO maintenance_reminders (
        title, last_km, interval_km, notes, veiculo_id, item_code, last_date, interval_days
      ) VALUES (?, ?, ?, '', ?, ?, ?, ?)`,
      [item.title, lastKm, item.intervalKm, veiculoId, item.code, today, item.intervalDays]
    );
  }
}

export async function createVehicle(data: CreateVehicleInput): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync(
    `INSERT INTO vehicles (
      vehicle_type, car_function, car_fuel, car_model, car_plate, car_year,
      km_atual, consumo_estimado, work_platforms, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.vehicleType,
      data.carFunction,
      data.carFuel ?? null,
      data.carModel ?? null,
      data.carPlate ?? null,
      data.carYear ?? null,
      data.kmAtual,
      data.consumoEstimado ?? 10,
      data.workPlatforms ?? null,
      new Date().toISOString(),
    ]
  );
  const vehicleId = result.lastInsertRowId;
  await seedMaintenancePlanForVehicle(vehicleId, data.vehicleType, data.carFuel, {
    lastKmByCode: data.maintenanceLastKm,
    kmAtual: data.kmAtual,
    seedUnknownHistory: data.seedUnknownHistory ?? !data.maintenanceLastKm,
  });
  await setActiveVehicle(vehicleId);
  return vehicleId;
}

export async function updateVehicle(
  id: number,
  fields: Partial<Pick<VehicleRow, 'car_model' | 'car_plate' | 'car_year' | 'car_fuel' | 'car_function' | 'vehicle_type' | 'km_atual' | 'consumo_estimado' | 'work_platforms'>>
): Promise<void> {
  const db = await getDb();
  const current = await getVehicleById(id);
  if (!current) throw new Error('Veículo não encontrado.');
  await db.runAsync(
    `UPDATE vehicles SET
      vehicle_type = ?, car_function = ?, car_fuel = ?, car_model = ?, car_plate = ?,
      car_year = ?, km_atual = ?, consumo_estimado = ?, work_platforms = ?
     WHERE id = ?`,
    [
      fields.vehicle_type ?? current.vehicle_type,
      fields.car_function ?? current.car_function,
      fields.car_fuel ?? current.car_fuel,
      fields.car_model ?? current.car_model,
      fields.car_plate ?? current.car_plate,
      fields.car_year ?? current.car_year,
      fields.km_atual ?? current.km_atual,
      fields.consumo_estimado ?? current.consumo_estimado,
      fields.work_platforms ?? current.work_platforms,
      id,
    ]
  );
}

function formatHoursToHuman(totalHours: number): string {
  if (!Number.isFinite(totalHours) || totalHours <= 0) return '0h 00m';
  const h = Math.floor(totalHours);
  const m = Math.round((totalHours - h) * 60);
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

/** Formato YYYY-MM para filtros por mês */
export function getMesSQL(date: Date): string {
  return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
}

// =============================================================================
// SETTINGS
// =============================================================================

export async function getAllSettings(): Promise<SettingsMap> {
  const db = await getDb();
  const rows = await db.getAllAsync<SettingsRow>('SELECT key, value FROM settings');
  return rows.reduce<SettingsMap>((acc, curr) => ({ ...acc, [curr.key]: curr.value }), {});
}

export async function saveSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
}

export async function saveConfigSettings(
  meta: number,
  consumo: number,
  opts?: { driverName?: string; custoPrevisto?: number; recomendacaoMinTurnosJanela?: number }
): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['meta_mensal', meta.toString()]);
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['consumo_estimado', consumo.toString()]);
  const activeId = await resolveVehicleId();
  if (activeId !== null) {
    await db.runAsync('UPDATE vehicles SET consumo_estimado = ? WHERE id = ?', [consumo, activeId]);
    if (opts?.custoPrevisto !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)', [`energy_reserve_${activeId}`, String(opts.custoPrevisto)]);
    }
  }
  if (opts?.driverName !== undefined) {
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['driver_name', opts.driverName]);
  }

  if (opts?.recomendacaoMinTurnosJanela !== undefined) {
    await db.runAsync(
      'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
      ['recommendation_min_turns_window', opts.recomendacaoMinTurnosJanela.toString()]
    );
  }
}

export async function getOnboardingStatus(): Promise<boolean> {
  const map = await getAllSettings();
  return map['onboarding_completed'] === '1';
}

export async function saveOnboardingAndStart(data: {
  driverName?: string;
  metaMensal?: number;
  vehicleType?: string;
  carModel?: string;
  carPlate?: string;
  carYear?: string;
  kmAtual?: number;
  consumoEstimado?: number;
  carFuel?: string;
  carFunction?: string;
  workPlatforms?: string; // NOVO: Plataformas de trabalho (Em formato JSON)
  manutencao?: { id?: number; itemCode?: string; lastKm: number; intervalKm: number; notes: string }[];
}): Promise<void> {
  const db = await getDb();
  await db.execAsync('BEGIN TRANSACTION;');
  try {
    if (data.driverName !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['driver_name', data.driverName]);
    }
    if (data.metaMensal !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['meta_mensal', data.metaMensal.toString()]);
    }
    if (data.vehicleType !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['vehicle_type', data.vehicleType]);
    }
    if (data.carModel !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['car_model', data.carModel]);
    }
    if (data.carPlate !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['car_plate', data.carPlate]);
    }
    if (data.carYear !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['car_year', data.carYear]);
    }
    if (data.kmAtual !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['km_atual', data.kmAtual.toString()]);
    }
    if (data.consumoEstimado !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['consumo_estimado', data.consumoEstimado.toString()]);
    }
    if (data.carFuel !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['car_fuel', data.carFuel]);
    }
    if (data.carFunction !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['car_function', data.carFunction]);
    }
    
    // INSERÇÃO DAS PLATAFORMAS (JSON ARRAY)
    if (data.workPlatforms !== undefined) {
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['work_platforms', data.workPlatforms]);
    }

    if (data.carFunction === 'trabalho') {
      const activities = readWorkActivities(data.workPlatforms);
      await db.runAsync('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
        [WORK_ACTIVITIES_KEY, JSON.stringify(activities)]);
    }

    const lastKmByCode: Record<string, number> = {};
    if (data.manutencao?.length) {
      for (const m of data.manutencao) {
        const code = m.itemCode || inferItemCodeFromTitle(String(m.id));
        lastKmByCode[code] = m.lastKm;
      }
    }

    const vehicleId = await createVehicle({
      vehicleType: data.vehicleType || 'carros',
      carFunction: data.carFunction || 'trabalho',
      carFuel: data.carFuel,
      carModel: data.carModel,
      carPlate: data.carPlate,
      carYear: data.carYear,
      kmAtual: data.kmAtual ?? 0,
      consumoEstimado: data.consumoEstimado,
      workPlatforms: data.workPlatforms,
      maintenanceLastKm: Object.keys(lastKmByCode).length ? lastKmByCode : undefined,
      seedUnknownHistory: !Object.keys(lastKmByCode).length,
    });

    if (data.manutencao?.length) {
      for (const m of data.manutencao) {
        if (m.itemCode) {
          await db.runAsync(
            `UPDATE maintenance_reminders
             SET last_km = ?, interval_km = ?, notes = ?
             WHERE veiculo_id = ? AND item_code = ?`,
            [m.lastKm, m.intervalKm, m.notes, vehicleId, m.itemCode]
          );
        }
      }
    }

    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['onboarding_completed', '1']);
    await db.execAsync('COMMIT;');
  } catch (error) {
    await db.execAsync('ROLLBACK;');
    throw error;
  }
}

export async function getVehicleSettings(): Promise<VehicleSettings> {
  const vehicle = await getActiveVehicle();
  if (vehicle) {
    return {
      car_model: vehicle.car_model ?? undefined,
      vehicle_type: vehicle.vehicle_type,
      carFuel: vehicle.car_fuel ?? undefined,
      carFunction: vehicle.car_function,
      car_plate: vehicle.car_plate ?? undefined,
      car_year: vehicle.car_year ?? undefined,
      workPlatforms: vehicle.work_platforms ?? undefined,
    };
  }
  const map = await getAllSettings();
  return {
    car_model: map['car_model'],
    vehicle_type: map['vehicle_type'],
    carFuel: map['car_fuel'],
    carFunction: map['car_function'],
    car_plate: map['car_plate'],
    car_year: map['car_year'],
    workPlatforms: map['work_platforms'],
  };
}

export async function updateVehicleSettings(modelo: string, placa: string, ano: string): Promise<void> {
  const vehicle = await getActiveVehicle();
  if (vehicle) {
    await updateVehicle(vehicle.id, { car_model: modelo, car_plate: placa, car_year: ano });
  }
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['car_model', modelo]);
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['car_plate', placa]);
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['car_year', ano]);
}

// =============================================================================
// SHIFTS
// =============================================================================

export async function insertShift(
  startTime: string,
  startKm: number,
  veiculoId?: number,
  options?: {
    status?: 'completed' | 'pending' | 'discarded';
    routePolyline?: string;
    carFunction?: string;
    captureMode?: Exclude<CaptureMode, 'legacy'>;
    sessionKind?: SessionKind;
    workActivity?: string;
  }
): Promise<number> {
  const db = await getDb();
  const vehicleId = veiculoId !== undefined ? await resolveVehicleId(veiculoId) : await resolveVehicleId();
  const status = options?.status ?? 'completed';
  const routePolyline = options?.routePolyline ?? null;
  const carFunction = options?.carFunction ?? null;
  const captureMode = options?.captureMode ?? 'manual';
  const sessionKind = options?.sessionKind ?? (status === 'pending' ? 'trip' : 'work_shift');
  const lifecycleState = 'recording';

  if (status !== 'pending' && vehicleId == null) {
    throw new Error('Nenhum veículo ativo. Cadastre um veículo antes de iniciar o turno.');
  }

  if (vehicleId != null) {
    const openShift = await db.getFirstAsync<{ id: number }>(
      "SELECT id FROM shifts WHERE end_time IS NULL AND lifecycle_state = 'recording' AND veiculo_id = ? ORDER BY id DESC LIMIT 1",
      [vehicleId]
    );
    if (openShift?.id) {
      throw new Error('Ja existe um turno aberto. Feche o turno atual antes de iniciar outro.');
    }
  }

  const result = await db.runAsync(
    `INSERT INTO shifts (start_time, start_km, veiculo_id, vehicle_id, status, route_polyline,
      car_function, capture_mode, session_kind, lifecycle_state, work_activity)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
     WHERE EXISTS (SELECT 1 FROM vehicles WHERE (? IS NULL OR id = ?) AND ${availableVehicle})`,
    [startTime, startKm, vehicleId, vehicleId, status, routePolyline, carFunction,
      captureMode, sessionKind, lifecycleState, sessionKind === 'work_shift' ? options?.workActivity?.trim() || null : null,
      vehicleId, vehicleId]
  );
  if (!result.changes) throw new Error('Veículo indisponível na garagem.');
  if (vehicleId != null) {
    await bumpVehicleOdometer(vehicleId, startKm);
  }
  return result.lastInsertRowId;
}

export async function updateShiftRoute(shiftId: number, routePolyline: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE shifts SET route_polyline = ? WHERE id = ?', [routePolyline, shiftId]);
}

/**
 * Une posições GPS de callbacks foreground/background numa transação SQLite.
 * Não substitui uma rota inteira por um lote possivelmente incompleto.
 * Recusa gravar quando a viagem já foi finalizada ou descartada.
 */
export async function mergeShiftRoutePoints(
  shiftId: number,
  newPoints: TrackedRoutePoint[]
): Promise<TrackedRoutePoint[]> {
  const db = await getDb();
  // A transação exclusiva do expo-sqlite retorna Promise<void>.
  // Guardamos o resultado depois de concluir a gravação atômica.
  let mergedResult: TrackedRoutePoint[] = [];
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync<{
      route_polyline: string | null;
      end_time: string | null;
      session_kind: string;
      status: string | null;
      lifecycle_state: string | null;
    }>('SELECT route_polyline, end_time, session_kind, status, lifecycle_state FROM shifts WHERE id = ?', [shiftId]);
    if (!row || row.end_time !== null || row.lifecycle_state !== 'recording' || row.status === 'discarded' || (row.status === 'completed' && row.session_kind !== 'work_shift')) {
      throw new Error(`Deslocamento #${shiftId} não está aberto para gravar rota.`);
    }
    let existing: unknown = [];
    if (row.route_polyline) {
      try { existing = JSON.parse(row.route_polyline); } catch { existing = []; }
    }
    const merged = mergeGpsRoute(existing, newPoints).points;
    await txn.runAsync('UPDATE shifts SET route_polyline = ? WHERE id = ?', [JSON.stringify(merged), shiftId]);
    mergedResult = merged;
  });
  return mergedResult;
}

export async function updateShiftStatus(
  shiftId: number,
  status: 'completed' | 'pending' | 'discarded',
  additional?: { endKm?: number; endTime?: string; veiculoId?: number; carFunction?: string }
): Promise<void> {
  const db = await getDb();
  // Compatibilidade com a coluna status da V7: a fase de gravação é
  // independente da fase de revisão e acompanha a mesma UPDATE atômica.
  const lifecycleState = lifecycleForStatusChange(status, additional?.endTime !== undefined);
  const sets = ['status = ?', 'lifecycle_state = ?'];
  const params: (string | number | null)[] = [status, lifecycleState];

  if (additional?.endKm !== undefined) {
    sets.push('end_km = ?');
    params.push(additional.endKm);
  }
  if (additional?.endTime !== undefined) {
    sets.push('end_time = ?');
    params.push(additional.endTime);
  }
  if (additional?.veiculoId !== undefined) {
    sets.push('veiculo_id = ?', 'vehicle_id = ?');
    params.push(additional.veiculoId, additional.veiculoId);
  }
  if (additional?.carFunction !== undefined) {
    sets.push('car_function = ?');
    params.push(additional.carFunction);
  }
  params.push(shiftId);

  await db.runAsync(
    `UPDATE shifts SET ${sets.join(', ')} WHERE id = ? AND lifecycle_state = 'recording'`,
    params
  );
}

/**
 * Finalização transacional e idempotente de uma viagem AUTOMÁTICA.
 * Um callback GPS e uma ação de notificação podem concorrer: somente a
 * primeira transição recording -> pending_review vence.
 * O ajuste da deriva acontece na mesma transação que grava o fim da viagem.
 */
export async function finalizeAutomaticShiftIfRecording(
  shiftId: number,
  nowMs: number,
  options: { force?: boolean; activityEvents?: VehicleActivityEvent[] } = {},
): Promise<boolean> {
  const db = await getDb();
  let finalized = false;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync<{
      id: number;
      start_time: string;
      route_polyline: string | null;
    }>(
      `SELECT id, start_time, route_polyline FROM shifts
       WHERE id = ? AND capture_mode = 'automatic' AND session_kind = 'trip'
         AND lifecycle_state = 'recording' AND end_time IS NULL`,
      [shiftId],
    );
    if (!row) return;
    let points: TrackedRoutePoint[] = [];
    try {
      const raw = JSON.parse(row.route_polyline || '[]');
      if (Array.isArray(raw)) points = raw as TrackedRoutePoint[];
    } catch { /* Rota antiga inválida: não inventar coordenadas. */ }
    const assessment = assessAutomaticTripStop(points, nowMs, options.activityEvents || []);
    if (!options.force && !assessment.shouldFinish) return;
    const safeStart = Date.parse(row.start_time);
    const endTimestamp = assessment.stationaryGpsConfirmed && assessment.arrivalAt !== null
      ? assessment.arrivalAt
      : options.force ? nowMs : (assessment.arrivalAt ?? nowMs);
    const finalEndTime = new Date(Math.max(
      Number.isFinite(safeStart) ? safeStart : 0,
      Math.min(nowMs, endTimestamp),
    )).toISOString();
    const result = await txn.runAsync(
      `UPDATE shifts SET route_polyline = ?, end_time = ?, status = 'pending',
       lifecycle_state = 'pending_review'
       WHERE id = ? AND capture_mode = 'automatic' AND lifecycle_state = 'recording'
         AND end_time IS NULL`,
      [JSON.stringify(assessment.routeOnFinish), finalEndTime, shiftId],
    );
    finalized = result.changes === 1;
  });
  return finalized;
}

/**
 * Histórico de deslocamentos individuais, com paginação e rota carregada sob demanda.
 * Não inclui turnos de trabalho; estes terão seu próprio resumo consolidado.
 * A listagem não consulta a polyline para evitar carregar milhares de coordenadas.
 */
export type TripHistoryFilter = 'all' | 'recording' | 'pending' | 'completed' | 'discarded';

/** Lista leve: o sinal de rota vem do SQLite, sem transportar todos os pontos GPS. */
export type TripHistoryRow = ShiftRow & { has_valid_route: number };

export async function getTripHistoryPage(
  filter: TripHistoryFilter = 'all',
  limit = 30,
  offset = 0,
): Promise<TripHistoryRow[]> {
  const db = await getDb();
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));
  const stateFilter = {
    all: " AND lifecycle_state != 'discarded'",
    recording: " AND lifecycle_state = 'recording'",
    pending: " AND lifecycle_state = 'pending_review'",
    completed: " AND lifecycle_state = 'completed'",
    discarded: " AND lifecycle_state = 'discarded'",
  }[filter];
  return db.getAllAsync<TripHistoryRow>(
    `SELECT id, start_time, end_time, start_km, end_km, total_breaks,
       veiculo_id, status, capture_mode, session_kind, lifecycle_state,
       NULL AS route_polyline, car_function, deleted_at, trash_expires_at, restore_lifecycle_state, restore_status,
       CASE
         WHEN route_polyline IS NULL OR json_valid(route_polyline) = 0 THEN 0
         WHEN json_type(route_polyline) != 'array' THEN 0
         ELSE EXISTS (
           SELECT 1 FROM json_each(route_polyline) AS point
           WHERE point.type = 'object'
             AND json_type(CASE WHEN point.type = 'object' THEN point.value ELSE '{}' END, '$.latitude') IN ('integer', 'real')
             AND json_type(CASE WHEN point.type = 'object' THEN point.value ELSE '{}' END, '$.longitude') IN ('integer', 'real')
             AND json_extract(CASE WHEN point.type = 'object' THEN point.value ELSE '{}' END, '$.latitude') BETWEEN -90 AND 90
             AND json_extract(CASE WHEN point.type = 'object' THEN point.value ELSE '{}' END, '$.longitude') BETWEEN -180 AND 180
         )
       END AS has_valid_route
     FROM shifts
     WHERE session_kind = 'trip' ${stateFilter}
     ORDER BY start_time DESC, id DESC LIMIT ? OFFSET ?`,
    [safeLimit, safeOffset],
  );
}

export async function getTripHistoryCount(filter: TripHistoryFilter = 'all'): Promise<number> {
  const db = await getDb();
  const stateFilter = {
    all: " AND lifecycle_state != 'discarded'",
    recording: " AND lifecycle_state = 'recording'",
    pending: " AND lifecycle_state = 'pending_review'",
    completed: " AND lifecycle_state = 'completed'",
    discarded: " AND lifecycle_state = 'discarded'",
  }[filter];
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) AS total FROM shifts WHERE session_kind = 'trip' ${stateFilter}`,
  );
  return row?.total ?? 0;
}

export async function getPendingShifts(): Promise<ShiftRow[]> {
  const db = await getDb();
  return db.getAllAsync<ShiftRow>(
    "SELECT * FROM shifts WHERE status = 'pending' AND lifecycle_state = 'pending_review' ORDER BY id DESC"
  );
}

export async function getPendingShiftsToClassify(): Promise<ShiftRow[]> {
  const db = await getDb();
  return db.getAllAsync<ShiftRow>(
    "SELECT * FROM shifts WHERE status = 'pending' AND lifecycle_state = 'pending_review' AND end_time IS NOT NULL ORDER BY id DESC"
  );
}

export async function getPendingShiftsCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM shifts WHERE status = 'pending' AND lifecycle_state = 'pending_review' AND end_time IS NOT NULL"
  );
  return row?.count ?? 0;
}

export async function classifyPendingShift(
  shiftId: number,
  data: {
    veiculoId: number;
    carFunction: 'trabalho' | 'passeio';
    startKm: number;
    endKm: number;
    routePolyline?: string;
  }
): Promise<void> {
  const db = await getDb();
  let classificationChanges = 0;
  if (data.routePolyline) {
    const update = await db.runAsync(
      `UPDATE shifts
       SET veiculo_id = ?, vehicle_id = ?, car_function = ?, start_km = ?, end_km = ?, status = 'completed', lifecycle_state = 'completed', route_polyline = ?
       WHERE id = ? AND lifecycle_state = 'pending_review' AND end_time IS NOT NULL`,
      [data.veiculoId, data.veiculoId, data.carFunction, data.startKm, data.endKm, data.routePolyline, shiftId]
    );
    classificationChanges = update.changes;
  } else {
    const update = await db.runAsync(
      `UPDATE shifts
       SET veiculo_id = ?, vehicle_id = ?, car_function = ?, start_km = ?, end_km = ?, status = 'completed', lifecycle_state = 'completed'
       WHERE id = ? AND lifecycle_state = 'pending_review' AND end_time IS NOT NULL`,
      [data.veiculoId, data.veiculoId, data.carFunction, data.startKm, data.endKm, shiftId]
    );
    classificationChanges = update.changes;
  }
  if (classificationChanges !== 1) {
    throw new Error('Esta viagem não está encerrada e pendente de classificação. Atualize a lista.');
  }
  await registerCompletedTripRetention(shiftId);
  await bumpVehicleOdometer(data.veiculoId, data.endKm);
}

/**
 * Arquiva um deslocamento na lixeira (7 dias). Bloqueia vínculos financeiros.
 * Falso positivo ainda aberto: encerra-o antes de arquivar para não restaurar uma
 * sessão GPS fantasma. Restaurá-lo produz pendência, nunca gravação em andamento.
 * Não altera vehicles.km_atual nem combustível, despesas ou outros registros.
 */
export async function moveTripToTrash(shiftId: number): Promise<void> {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const shift = await txn.getFirstAsync<ShiftRow>(
      'SELECT * FROM shifts WHERE id = ?', [shiftId]);
    if (!shift) throw new Error('Deslocamento não encontrado.');
    const link = await txn.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM rides WHERE shift_id = ?', [shiftId]);
    const reason = trashEligibility(shift.lifecycle_state, shift.session_kind,
      shift.car_function, link?.total ?? 0, shift.capture_mode);
    if (reason) throw new Error(reason);
    const now = Date.now();
    const { deletedAt, expiresAt } = trashPeriod(now);
    const originalState = shift.lifecycle_state === 'recording' ? 'pending_review' : shift.lifecycle_state;
    const originalStatus = originalState === 'completed' ? 'completed' : 'pending';
    const result = await txn.runAsync(
      `UPDATE shifts SET status = 'discarded', lifecycle_state = 'discarded',
         deleted_at = ?, trash_expires_at = ?, restore_lifecycle_state = ?, restore_status = ?,
         end_time = CASE WHEN end_time IS NULL THEN ? ELSE end_time END
       WHERE id = ? AND lifecycle_state = ? AND session_kind = 'trip'`,
      [deletedAt, expiresAt, originalState, originalStatus, deletedAt, shiftId, shift.lifecycle_state]
    );
    if (result.changes !== 1) throw new Error('Deslocamento alterado durante o descarte. Atualize a lista.');
  });
}

/** Compatibilidade com telas/notificações anteriores. */
export async function discardShift(shiftId: number): Promise<void> {
  await moveTripToTrash(shiftId);
}

export async function restoreTripFromTrash(shiftId: number): Promise<void> {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync<ShiftRow>('SELECT * FROM shifts WHERE id = ?', [shiftId]);
    if (!row || row.lifecycle_state !== 'discarded' || !row.deleted_at) {
      throw new Error('Esta viagem não está na lixeira recuperável.');
    }
    const state = restorationState(row.restore_lifecycle_state);
    if (!state || !row.trash_expires_at || !Number.isFinite(Date.parse(row.trash_expires_at))
      || Date.parse(row.trash_expires_at) <= Date.now()) {
      throw new Error('O prazo de recuperação expirou ou o descarte é anterior à lixeira.');
    }
    const status = state === 'completed' ? 'completed' : 'pending';
    const result = await txn.runAsync(
      `UPDATE shifts SET status = ?, lifecycle_state = ?, deleted_at = NULL,
         trash_expires_at = NULL, restore_lifecycle_state = NULL, restore_status = NULL
       WHERE id = ? AND lifecycle_state = 'discarded' AND deleted_at = ?`,
      [status, state, shiftId, row.deleted_at]
    );
    if (result.changes !== 1) throw new Error('Não foi possível restaurar; atualize a lista.');
  });
}

/** Exclusão física somente após o descarte, sem dependências de receitas. */
export async function deleteTripPermanently(shiftId: number): Promise<void> {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync<ShiftRow>('SELECT * FROM shifts WHERE id = ?', [shiftId]);
    if (!row || row.session_kind !== 'trip' || row.lifecycle_state !== 'discarded' || !row.deleted_at) {
      throw new Error('Apenas viagens da lixeira recuperável podem ser excluídas.');
    }
    if (row.car_function === 'trabalho' && row.restore_lifecycle_state === 'completed') {
      throw new Error('Viagem profissional concluída: exclusão bloqueada até revisão financeira.');
    }
    const links = await txn.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM rides WHERE shift_id = ?', [shiftId]);
    if ((links?.total ?? 0) > 0) throw new Error('A viagem possui receitas vinculadas.');
    await txn.runAsync("DELETE FROM trip_gps_retention WHERE shift_id = ?", [shiftId]);
    const result = await txn.runAsync(
      "DELETE FROM shifts WHERE id = ? AND lifecycle_state = 'discarded' AND deleted_at IS NOT NULL", [shiftId]
    );
    if (result.changes !== 1) throw new Error('Não foi possível excluir; atualize a lista.');
  });
}

/** Purga segura de registros com prazo vencido, chamada ao acessar histórico. */
export async function purgeExpiredTripTrash(): Promise<number> {
  const db = await getDb();
  let removed = 0;
  const now = new Date().toISOString();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const expired = await txn.getAllAsync<{ id: number }>(
      `SELECT s.id FROM shifts s WHERE s.session_kind = 'trip'
         AND s.lifecycle_state = 'discarded' AND s.deleted_at IS NOT NULL
         AND s.trash_expires_at IS NOT NULL AND s.trash_expires_at <= ?
         AND NOT (s.car_function = 'trabalho' AND s.restore_lifecycle_state = 'completed')
         AND NOT EXISTS (SELECT 1 FROM rides r WHERE r.shift_id = s.id)
       ORDER BY s.trash_expires_at ASC LIMIT 50`, [now]
    );
    for (const row of expired) {
      await txn.runAsync("DELETE FROM trip_gps_retention WHERE shift_id = ?", [row.id]);
      const result = await txn.runAsync(
        "DELETE FROM shifts WHERE id = ? AND lifecycle_state = 'discarded' AND trash_expires_at <= ?", [row.id, now]
      );
      removed += result.changes;
    }
  });
  return removed;
}

export async function isGhostTrackingPaused(): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'ghost_tracking_paused_until'"
  );
  if (!row?.value) return false;
  const until = parseInt(row.value, 10);
  return Number.isFinite(until) && until > Date.now();
}

export async function pauseGhostTracking(durationMs: number = 2 * 60 * 60 * 1000): Promise<void> {
  const db = await getDb();
  const until = Date.now() + durationMs;
  await db.runAsync(
    "INSERT OR REPLACE INTO settings (key, value) VALUES ('ghost_tracking_paused_until', ?)",
    [String(until)]
  );
}

export async function clearGhostTrackingPause(): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR REPLACE INTO settings (key, value) VALUES ('ghost_tracking_paused_until', '0')"
  );
}

export async function getGhostActiveShiftId(): Promise<number | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'ghost_active_shift_id'"
  );
  if (!row?.value) return null;
  const id = parseInt(row.value, 10);
  if (!Number.isInteger(id) || id <= 0) return null;
  const shift = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM shifts WHERE id = ? AND capture_mode = 'automatic'
       AND session_kind = 'trip' AND lifecycle_state = 'recording' AND end_time IS NULL`,
    [id]
  );
  if (!shift) {
    await setGhostActiveShiftId(null);
    return null;
  }
  return id;
}

export async function getManualActiveShiftId(): Promise<number | null> {
  const settings = await getAllSettings();
  const id = Number(settings['manual_active_shift_id']);
  if (!Number.isInteger(id) || id <= 0) return null;
  const db = await getDb();
  const shift = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM shifts WHERE id = ? AND capture_mode = 'manual'
       AND session_kind = 'trip' AND lifecycle_state = 'recording' AND end_time IS NULL`,
    [id]
  );
  if (!shift) {
    await setManualActiveShiftId(null);
    return null;
  }
  return id;
}

export async function setManualActiveShiftId(shiftId: number | null): Promise<void> {
  const db = await getDb();
  if (shiftId === null) {
    await db.runAsync("DELETE FROM settings WHERE key = 'manual_active_shift_id'");
  } else {
    await db.runAsync(
      'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
      ['manual_active_shift_id', String(shiftId)]
    );
  }
}

export async function setGhostActiveShiftId(shiftId: number | null): Promise<void> {
  const db = await getDb();
  if (shiftId === null) {
    await db.runAsync("DELETE FROM settings WHERE key = 'ghost_active_shift_id'");
  } else {
    await db.runAsync(
      "INSERT OR REPLACE INTO settings (key, value) VALUES ('ghost_active_shift_id', ?)",
      [String(shiftId)]
    );
  }
}

/** Não apaga um novo deslocamento caso a viagem antiga termine em paralelo. */
export async function clearGhostActiveShiftIdIfMatches(shiftId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "DELETE FROM settings WHERE key = 'ghost_active_shift_id' AND value = ?",
    [String(shiftId)],
  );
}

export async function getOpenShiftId(veiculoId?: number, kind: 'trip' | 'work_shift' = 'work_shift'): Promise<number | null> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  if (vehicleId == null) return null;
  const rows = await db.getAllAsync<{ id: number }>(
    `SELECT id FROM shifts WHERE end_time IS NULL AND veiculo_id = ?
       AND capture_mode = 'manual' AND session_kind = ? AND lifecycle_state = 'recording'
       ORDER BY id DESC LIMIT 1`,
    [vehicleId, kind]
  );
  return rows.length > 0 ? rows[0].id : null;
}

export async function getOpenShift(veiculoId?: number, kind: 'trip' | 'work_shift' = 'work_shift'): Promise<ShiftRow | null> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  if (vehicleId == null) return null;
  const row = await db.getFirstAsync<ShiftRow>(
    `SELECT * FROM shifts WHERE end_time IS NULL AND veiculo_id = ?
       AND capture_mode = 'manual' AND session_kind = ? AND lifecycle_state = 'recording'
       ORDER BY id DESC LIMIT 1`,
    [vehicleId, kind]
  );
  return row ?? null;
}

export async function getShiftById(shiftId: number): Promise<ShiftRow | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<ShiftRow>(
    'SELECT * FROM shifts WHERE id = ?',
    [shiftId]
  );
  return row ?? null;
}

export async function getShiftStartKm(shiftId: number): Promise<number | null> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ start_km: number }>(
    'SELECT start_km FROM shifts WHERE id = ?',
    [shiftId]
  );
  return rows.length > 0 ? rows[0].start_km : null;
}

export async function getShiftTimeRange(shiftId: number): Promise<{ start_time: string; end_time: string | null } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ start_time: string; end_time: string | null }>(
    'SELECT start_time, end_time FROM shifts WHERE id = ?',
    [shiftId]
  );
  return row ?? null;
}

export async function getWorkedHoursToday(veiculoId?: number): Promise<number> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  if (vehicleId == null) return 0;
  const turnosHojeRows = await db.getAllAsync<{ start_time: string; end_time: string | null }>(
    `SELECT start_time, end_time FROM shifts
     WHERE veiculo_id = ? AND lifecycle_state <> 'discarded' AND date(start_time, 'localtime') = date('now', 'localtime')`,
    [vehicleId]
  );

  let horasHoje = 0;
  for (const turno of turnosHojeRows) {
    const start = new Date(turno.start_time);
    const end = turno.end_time ? new Date(turno.end_time) : new Date();
    const horas = Math.max((end.getTime() - start.getTime()) / 36e5, 0);
    horasHoje += horas;
  }

  return horasHoje;
}

export async function updateShiftEnd(shiftId: number, endTime: string, endKm: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE shifts SET end_time = ?, end_km = ? WHERE id = ?',
    [endTime, endKm, shiftId]
  );
  const shift = await db.getFirstAsync<{ veiculo_id: number | null }>('SELECT veiculo_id FROM shifts WHERE id = ?', [shiftId]);
  if (shift?.veiculo_id) await bumpVehicleOdometer(shift.veiculo_id, endKm);
}

export async function getMaxFuelKmInRange(startTimeIso: string, endTimeIso: string, veiculoId?: number): Promise<number | null> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  const row = await db.getFirstAsync<{ max_km: number | null }>(
    `SELECT MAX(current_km) as max_km
     FROM energy_history
     WHERE datetime(date) >= datetime(?) AND datetime(date) <= datetime(?)
       AND (? IS NULL OR veiculo_id = ?)`,
    [startTimeIso, endTimeIso, vehicleId, vehicleId]
  );
  return row?.max_km ?? null;
}

export async function closeShiftWithRides(
  shiftId: number,
  endTime: string,
  endKm: number,
  rides: CloseShiftRideInput[],
  routePolyline?: string
): Promise<void> {
  const db = await getDb();
  await db.execAsync('BEGIN TRANSACTION;');
  try {
    const result = await db.runAsync(
      `UPDATE shifts SET end_time = ?, end_km = ?, status = 'completed', lifecycle_state = 'completed',
         route_polyline = COALESCE(?, route_polyline) WHERE id = ? AND end_time IS NULL`,
      [endTime, endKm, routePolyline ?? null, shiftId]
    );
    if (!result.changes) throw new Error('Turno já encerrado ou indisponível.');
    const shift = await db.getFirstAsync<{ veiculo_id: number | null }>('SELECT veiculo_id FROM shifts WHERE id = ?', [shiftId]);
    if (shift?.veiculo_id) await bumpVehicleOdometer(shift.veiculo_id, endKm);

    for (const ride of rides) {
      if (ride.amount <= 0 || ride.rideCount <= 0) continue;
      await db.runAsync(
        'INSERT INTO rides (shift_id, platform, amount, ride_count, timestamp) VALUES (?, ?, ?, ?, ?)',
        [shiftId, ride.platform, ride.amount, ride.rideCount, endTime]
      );
    }

    await db.execAsync('COMMIT;');
  } catch (error) {
    await db.execAsync('ROLLBACK;');
    throw error;
  }
  // Nova classificação profissional: as receitas e o hodômetro permanecem separados.
  await registerCompletedTripRetention(shiftId);
}

export async function completePasseioShift(
  shiftId: number,
  endKm: number,
  endTime: string,
  routePolyline?: string
): Promise<void> {
  const db = await getDb();
  if (routePolyline) {
    await db.runAsync(
      "UPDATE shifts SET end_time = ?, end_km = ?, status = 'completed', lifecycle_state = 'completed', route_polyline = ? WHERE id = ?",
      [endTime, endKm, routePolyline, shiftId]
    );
  } else {
    await db.runAsync(
      "UPDATE shifts SET end_time = ?, end_km = ?, status = 'completed', lifecycle_state = 'completed' WHERE id = ?",
      [endTime, endKm, shiftId]
    );
  }

  const shift = await db.getFirstAsync<{ veiculo_id: number | null }>(
    'SELECT veiculo_id FROM shifts WHERE id = ?',
    [shiftId]
  );
  if (shift?.veiculo_id) {
    await bumpVehicleOdometer(shift.veiculo_id, endKm);
  }
  await registerCompletedTripRetention(shiftId);
}

// =============================================================================
// RIDES
// =============================================================================

export async function insertRide(
  shiftId: number,
  platform: string,
  amount: number,
  rideCount: number,
  timestamp: string
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO rides (shift_id, platform, amount, ride_count, timestamp) VALUES (?, ?, ?, ?, ?)',
    [shiftId, platform, amount, rideCount, timestamp]
  );
}

// =============================================================================
// FUEL LOGS
// =============================================================================

export async function settleCharge(id: number, amount: number) {
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Valor inválido.');
  const db = await getDb();
  const result = await db.runAsync("UPDATE energy_logs SET total_paid = ? WHERE id = ? AND source = 'Eletricidade' AND total_paid IS NULL", [amount, id]);
  if (!result.changes) throw new Error('A recarga já foi atualizada.');
}

export async function insertEnergyLog(vehicleId: number, date: string, km: number, source: Energy,
  quantity: number, total: number | null, site: string | null, full: boolean) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async txn => {
    const result = await txn.runAsync(
      `INSERT INTO energy_logs (veiculo_id,date,current_km,source,quantity,total_paid,charging_site,is_full_tank)
       SELECT id,?,?,?,?,?,?,? FROM vehicles WHERE id = ? AND COALESCE(km_atual,0) <= ? AND ${availableVehicle}`,
      [date, km, source, quantity, total, site, full ? 1 : 0, vehicleId, km]);
    if (!result.changes) throw new Error('Confira o veículo ativo e o hodômetro atual.');
    await txn.runAsync('UPDATE vehicles SET km_atual = ? WHERE id = ?', [km, vehicleId]);
  });
}

export async function insertFuelLog(
  date: string,
  currentKm: number,
  liters: number,
  totalPaid: number,
  pricePerLiter: number,
  isFullTank: boolean,
  veiculoId?: number
): Promise<void> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  await db.runAsync(
    `INSERT INTO fuel_logs (date, current_km, liters, total_paid, price_per_liter, is_full_tank, veiculo_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [date, currentKm, liters, totalPaid, pricePerLiter, isFullTank ? 1 : 0, vehicleId]
  );
  if (vehicleId != null) await bumpVehicleOdometer(vehicleId, currentKm);
}

// =============================================================================
// EXPENSES
// =============================================================================

export async function getExpensesByMonth(mesAlvo: string, veiculoId?: number): Promise<ExpenseRow[]> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  if (vehicleId == null) return [];
  const rows = await db.getAllAsync<ExpenseRow>(
    "SELECT * FROM expenses WHERE strftime('%Y-%m', date, 'localtime') = ? AND veiculo_id = ? ORDER BY date DESC",
    [mesAlvo, vehicleId]
  );
  return rows;
}

export async function insertExpense(
  category: string,
  description: string,
  amount: number,
  date: string,
  isPersonal: boolean,
  veiculoId?: number
): Promise<void> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  await db.runAsync(
    'INSERT INTO expenses (category, description, amount, date, is_personal, veiculo_id) VALUES (?, ?, ?, ?, ?, ?)',
    [category, description, amount, date, isPersonal ? 1 : 0, vehicleId]
  );
}

export async function deleteExpense(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
}

// =============================================================================
// MAINTENANCE
// =============================================================================

export async function getMaintenanceReminders(veiculoId?: number): Promise<MaintenanceReminder[]> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  if (vehicleId == null) return [];

  const rows = await db.getAllAsync<MaintenanceReminder>(
    'SELECT * FROM maintenance_reminders WHERE veiculo_id = ? ORDER BY id ASC',
    [vehicleId]
  );
  if (rows.length > 0) return rows;

  const vehicle = await getVehicleById(vehicleId);
  if (!vehicle) return [];
  await seedMaintenancePlanForVehicle(vehicleId, vehicle.vehicle_type, vehicle.car_fuel, {
    kmAtual: vehicle.km_atual,
    seedUnknownHistory: true,
  });
  return db.getAllAsync<MaintenanceReminder>(
    'SELECT * FROM maintenance_reminders WHERE veiculo_id = ? ORDER BY id ASC',
    [vehicleId]
  );
}

export async function updateMaintenanceReminder(
  id: number,
  lastKm: number,
  intervalKm: number,
  notes: string,
  intervalDays?: number
): Promise<void> {
  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);
  if (intervalDays != null) {
    await db.runAsync(
      'UPDATE maintenance_reminders SET last_km = ?, interval_km = ?, notes = ?, last_date = ?, interval_days = ? WHERE id = ?',
      [lastKm, intervalKm, notes, today, intervalDays, id]
    );
  } else {
    await db.runAsync(
      'UPDATE maintenance_reminders SET last_km = ?, interval_km = ?, notes = ?, last_date = ? WHERE id = ?',
      [lastKm, intervalKm, notes, today, id]
    );
  }
  const reminder = await db.getFirstAsync<{ veiculo_id: number | null }>(
    'SELECT veiculo_id FROM maintenance_reminders WHERE id = ?',
    [id]
  );
  if (reminder?.veiculo_id) await bumpVehicleOdometer(reminder.veiculo_id, lastKm);
}

// =============================================================================
// FIXED COSTS
// =============================================================================

export async function getFixedCosts(): Promise<FixedCostRow[]> {
  const db = await getDb();
  return db.getAllAsync<FixedCostRow>('SELECT * FROM fixed_costs ORDER BY id ASC');
}

export async function upsertFixedCost(name: string, annualAmount: number, enabled = true): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO fixed_costs (name, annual_amount, enabled)
     VALUES (?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET annual_amount = excluded.annual_amount, enabled = excluded.enabled`,
    [name, annualAmount, enabled ? 1 : 0]
  );
}

// =============================================================================
// DASHBOARD (DataContext)
// =============================================================================

export async function getDashboardData(veiculoId?: number): Promise<DashboardData> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);

  const settingsResult = await db.getAllAsync<SettingsRow>('SELECT key, value FROM settings');
  const settingsMap = settingsResult.reduce<SettingsMap>((acc, curr) => ({ ...acc, [curr.key]: curr.value }), {});
  const vehicle = vehicleId != null ? await getVehicleById(vehicleId) : null;

  const turnoResult = vehicleId == null
    ? []
    : await db.getAllAsync<{ id: number }>(
      `SELECT id FROM shifts WHERE end_time IS NULL AND veiculo_id = ?
         AND capture_mode = 'manual' AND session_kind = 'work_shift' AND lifecycle_state = 'recording'
         ORDER BY id DESC LIMIT 1`,
      [vehicleId]
    );
  const turnoAbertoId = turnoResult.length > 0 ? turnoResult[0].id : null;

  let kmAtual = vehicleId != null ? await computeVehicleOdometer(vehicleId) : 0;
  if (kmAtual === 0) {
    kmAtual = vehicle?.km_atual ?? parseFloat(settingsMap['km_atual'] ?? '0');
  }

  const energyRows = vehicleId == null ? [] : await db.getAllAsync<EnergyRow>(
    'SELECT * FROM energy_history WHERE veiculo_id = ? ORDER BY current_km, date, ABS(id)', [vehicleId]);

  const caixaResult = vehicleId == null
    ? [{ total: 0 }]
    : await db.getAllAsync<{ total: number }>(`
    SELECT SUM(r.amount) as total FROM rides r
    INNER JOIN shifts s ON s.id = r.shift_id
    WHERE s.lifecycle_state <> 'discarded' AND s.veiculo_id = ?
      AND strftime('%Y-%m', r.timestamp, 'localtime') = strftime('%Y-%m', 'now', 'localtime')
  `, [vehicleId]);
  const receitaBruta = caixaResult[0]?.total ?? 0;

  const fuelResult = vehicleId == null
    ? [{ total: 0 }]
    : await db.getAllAsync<{ total: number }>(`
    SELECT SUM(total_paid) as total FROM energy_history
    WHERE veiculo_id = ? AND strftime('%Y-%m', date, 'localtime') = strftime('%Y-%m', 'now', 'localtime')
  `, [vehicleId]);
  const custoCombustivel = fuelResult[0]?.total ?? 0;

  const despCarroRes = vehicleId == null
    ? [{ total: 0 }]
    : await db.getAllAsync<{ total: number }>(`
    SELECT SUM(amount) as total FROM expenses
    WHERE veiculo_id = ? AND strftime('%Y-%m', date, 'localtime') = strftime('%Y-%m', 'now', 'localtime') AND (is_personal = 0 OR is_personal IS NULL)
  `, [vehicleId]);
  const despesasCarro = despCarroRes[0]?.total ?? 0;

  const despPessoalRes = vehicleId == null
    ? [{ total: 0 }]
    : await db.getAllAsync<{ total: number }>(`
    SELECT SUM(amount) as total FROM expenses
    WHERE veiculo_id = ? AND strftime('%Y-%m', date, 'localtime') = strftime('%Y-%m', 'now', 'localtime') AND is_personal = 1
  `, [vehicleId]);
  const despesasPessoais = despPessoalRes[0]?.total ?? 0;

  const gastosCarroTotal = custoCombustivel + despesasCarro;
  const lucroOperacional = receitaBruta - gastosCarroTotal;
  const saldoCaixa = lucroOperacional - despesasPessoais;

  const horasResult = vehicleId == null
    ? [{ total: 0 }]
    : await db.getAllAsync<{ total: number }>(`
    SELECT SUM((julianday(end_time) - julianday(start_time)) * 24) as total FROM shifts
    WHERE veiculo_id = ? AND lifecycle_state <> 'discarded' AND strftime('%Y-%m', start_time, 'localtime') = strftime('%Y-%m', 'now', 'localtime') AND end_time IS NOT NULL
  `, [vehicleId]);
  const totalH = horasResult[0]?.total ?? 0;

  const horasHoje = await getWorkedHoursToday(vehicleId ?? undefined);

  const consumoEstimado = vehicle?.consumo_estimado ?? parseFloat(settingsMap['consumo_estimado'] ?? '10.0');
  const metaMensal = parseFloat(settingsMap['meta_mensal'] ?? '4000');
  const custoPrevisto = parseFloat(settingsMap[`energy_reserve_${vehicleId}`] ?? settingsMap['custo_previsto'] ?? '0.30');
  const recomendacaoMinTurnosRaw = parseInt(settingsMap['recommendation_min_turns_window'] ?? '3', 10);
  const recomendacaoMinTurnos = Number.isFinite(recomendacaoMinTurnosRaw)
    ? Math.min(20, Math.max(1, recomendacaoMinTurnosRaw))
    : 3;
  const meiEnabled = settingsMap['mei_enabled'] !== '0';
  const meiTaxRate = parseFloat(settingsMap['mei_tax_rate'] ?? '0.06');
  const backupLastExportedAt = settingsMap['backup_last_exported_at'] ?? '';

  const fixedCostsRes = await db.getAllAsync<{ total: number }>(
    'SELECT COALESCE(SUM(annual_amount), 0) as total FROM fixed_costs WHERE enabled = 1'
  );
  const totalCustosFixosAno = fixedCostsRes[0]?.total ?? 0;
  const reservaCustosFixosDia = totalCustosFixosAno / 365;
  const meiDasEstimadoMes = meiEnabled ? receitaBruta * meiTaxRate : 0;

  const energy = energyEstimate(energyRows, vehicle?.car_fuel ?? null, consumoEstimado);
  let reference: number | null = null;
  try {
    reference = JSON.parse(settingsMap['offer_preferences_' + vehicleId] || '{}')?.reference ?? null;
  } catch { /* Preferência inválida: usar somente o histórico disponível. */ }
  const offerOperatingCost = offerCost(energy.cost, energy.measured, reference, custoPrevisto);
  const consumoCalculado = energy.measured;
  const precoGasolinaMedio = energy.price ?? 0;
  const custoTotalPorKmEstimado = (energy.cost ?? 0) + custoPrevisto;

  const turnosMesRows = await db.getAllAsync<{
    start_time: string;
    end_time: string;
    start_km: number;
    end_km: number;
    receita: number;
  }>(
    `SELECT s.start_time, s.end_time, s.start_km, s.end_km, COALESCE(SUM(r.amount), 0) as receita
     FROM shifts s
     LEFT JOIN rides r ON r.shift_id = s.id
      WHERE s.end_time IS NOT NULL AND s.lifecycle_state <> 'discarded'
        AND s.veiculo_id = ?
        AND strftime('%Y-%m', s.start_time, 'localtime') = strftime('%Y-%m', 'now', 'localtime')
     GROUP BY s.id`,
    [vehicleId ?? -1]
  );

  const periodAgg = {
    dia: { turnos: 0, horas: 0, receita: 0, custo: 0 },
    noite: { turnos: 0, horas: 0, receita: 0, custo: 0 },
  };

  for (const turno of turnosMesRows) {
    const start = new Date(turno.start_time);
    const end = new Date(turno.end_time);
    const horas = Math.max((end.getTime() - start.getTime()) / 36e5, 0.25);
    const km = Math.max((turno.end_km ?? 0) - (turno.start_km ?? 0), 0);
    const custoEstimado = km * custoTotalPorKmEstimado;

    const hour = start.getHours();
    const periodo: 'dia' | 'noite' = hour >= 6 && hour < 18 ? 'dia' : 'noite';
    periodAgg[periodo].turnos += 1;
    periodAgg[periodo].horas += horas;
    periodAgg[periodo].receita += turno.receita ?? 0;
    periodAgg[periodo].custo += custoEstimado;
  }

  const diaReceitaHora = periodAgg.dia.horas > 0 ? periodAgg.dia.receita / periodAgg.dia.horas : 0;
  const noiteReceitaHora = periodAgg.noite.horas > 0 ? periodAgg.noite.receita / periodAgg.noite.horas : 0;
  const diaCustoHora = periodAgg.dia.horas > 0 ? periodAgg.dia.custo / periodAgg.dia.horas : 0;
  const noiteCustoHora = periodAgg.noite.horas > 0 ? periodAgg.noite.custo / periodAgg.noite.horas : 0;
  const diaLucroHora = diaReceitaHora - diaCustoHora;
  const noiteLucroHora = noiteReceitaHora - noiteCustoHora;

  const melhorTurnoReceitaHora: 'Dia' | 'Noite' | 'Empate' =
    diaReceitaHora === noiteReceitaHora ? 'Empate' : diaReceitaHora > noiteReceitaHora ? 'Dia' : 'Noite';
  const melhorTurnoLucroHora: 'Dia' | 'Noite' | 'Empate' =
    diaLucroHora === noiteLucroHora ? 'Empate' : diaLucroHora > noiteLucroHora ? 'Dia' : 'Noite';

  const mediaReceitaHoraMes = totalH > 0 ? receitaBruta / totalH : 0;
  const mediaCustoHoraMes = totalH > 0 ? gastosCarroTotal / totalH : 0;
  const mediaLucroHoraMes = mediaReceitaHoraMes - mediaCustoHoraMes;

  const insight =
    melhorTurnoLucroHora === 'Empate'
      ? 'Dia e noite estao com desempenho parecido em lucro por hora neste mes.'
      : melhorTurnoLucroHora === 'Dia'
        ? `Turno do dia rende melhor: +R$ ${(diaLucroHora - noiteLucroHora).toFixed(2)}/h vs noite.`
        : `Turno da noite rende melhor: +R$ ${(noiteLucroHora - diaLucroHora).toFixed(2)}/h vs dia.`;

  const shifts30d = await db.getAllAsync<{
    id: number;
    start_time: string;
    end_time: string;
    start_km: number;
    end_km: number;
    receita: number;
  }>(
    `SELECT s.id, s.start_time, s.end_time, s.start_km, s.end_km, COALESCE(SUM(r.amount), 0) as receita
     FROM shifts s
     LEFT JOIN rides r ON r.shift_id = s.id
     WHERE s.end_time IS NOT NULL AND s.lifecycle_state <> 'discarded'
       AND s.veiculo_id = ?
       AND datetime(s.start_time, 'localtime') >= datetime('now', 'localtime', '-30 day')
     GROUP BY s.id`,
    [vehicleId ?? -1]
  );

  const janelaAgg = new Map<string, {
    turnos: number;
    horas: number;
    receita: number;
    custo: number;
    lucro: number;
  }>();
  const RECOMENDACAO_JANELA_HORAS = 2;

  let totalHoras30d = 0;
  let totalLucro30d = 0;

  for (const shift of shifts30d) {
    const start = new Date(shift.start_time);
    const end = new Date(shift.end_time);
    const horas = Math.max((end.getTime() - start.getTime()) / 36e5, 0.25);
    const km = Math.max((shift.end_km ?? 0) - (shift.start_km ?? 0), 0);
    const custo = km * custoTotalPorKmEstimado;
    const lucro = (shift.receita ?? 0) - custo;

    totalHoras30d += horas;
    totalLucro30d += lucro;

    const bucketStart = Math.floor(start.getHours() / RECOMENDACAO_JANELA_HORAS) * RECOMENDACAO_JANELA_HORAS;
    const bucketEnd = (bucketStart + RECOMENDACAO_JANELA_HORAS) % 24;
    const label = `${bucketStart.toString().padStart(2, '0')}h-${bucketEnd.toString().padStart(2, '0')}h`;

    const atual = janelaAgg.get(label) ?? { turnos: 0, horas: 0, receita: 0, custo: 0, lucro: 0 };
    atual.turnos += 1;
    atual.horas += horas;
    atual.receita += shift.receita ?? 0;
    atual.custo += custo;
    atual.lucro += lucro;
    janelaAgg.set(label, atual);
  }

  let melhorJanela = 'Sem dados';
  let melhorMetricas = { turnos: 0, horas: 0, receitaHora: 0, custoHora: 0, lucroHora: 0 };

  for (const [label, agg] of janelaAgg.entries()) {
    if (agg.turnos < recomendacaoMinTurnos) {
      continue;
    }

    const receitaHora = agg.horas > 0 ? agg.receita / agg.horas : 0;
    const custoHora = agg.horas > 0 ? agg.custo / agg.horas : 0;
    const lucroHora = agg.horas > 0 ? agg.lucro / agg.horas : 0;

    if (lucroHora > melhorMetricas.lucroHora) {
      melhorJanela = label;
      melhorMetricas = {
        turnos: agg.turnos,
        horas: agg.horas,
        receitaHora,
        custoHora,
        lucroHora,
      };
    }
  }

  const mediaLucroHora30d = totalHoras30d > 0 ? totalLucro30d / totalHoras30d : 0;
  const ganhoVsMedia = melhorMetricas.lucroHora - mediaLucroHora30d;

  const insightHorario =
    melhorJanela === 'Sem dados'
      ? `Ainda sem historico suficiente nos ultimos 30 dias para recomendar horario com confianca (minimo de ${recomendacaoMinTurnos} turnos por janela).`
      : `Priorize ${melhorJanela}: lucro medio de R$ ${melhorMetricas.lucroHora.toFixed(2)}/h (${ganhoVsMedia >= 0 ? '+' : ''}R$ ${ganhoVsMedia.toFixed(2)}/h vs media 30d).`;

  return {
    turnoAbertoId,
    kmAtual,
    consumoMedio: consumoCalculado,
    consumoEstimado,
    precoGasolinaMedio,
    energyCostKm: energy.cost,
    offerOperatingCost,
    partialEnergyPrice: energy.partialPrice,
    metaMensal,
    faturamento: receitaBruta,
    lucroOperacional,
    gastosCarro: gastosCarroTotal,
    gastosPessoais: despesasPessoais,
    saldoCaixa,
    horasTrabalhadasMes: formatHoursToHuman(totalH),
    horasTrabalhadasHoje: formatHoursToHuman(horasHoje),
    horasTrabalhadasHojeDecimal: horasHoje,
    mediaReceitaHoraMes,
    mediaCustoHoraMes,
    mediaLucroHoraMes,
    custoPrevisto,
    reservaCustosFixosDia,
    meiDasEstimadoMes,
    backupLastExportedAt,
    comparativoTurnos: {
      melhorTurnoReceitaHora,
      melhorTurnoLucroHora,
      dia: {
        turnos: periodAgg.dia.turnos,
        horas: periodAgg.dia.horas,
        receitaHora: diaReceitaHora,
        custoHora: diaCustoHora,
        lucroHora: diaLucroHora,
      },
      noite: {
        turnos: periodAgg.noite.turnos,
        horas: periodAgg.noite.horas,
        receitaHora: noiteReceitaHora,
        custoHora: noiteCustoHora,
        lucroHora: noiteLucroHora,
      },
      insight,
    },
    recomendacaoHorario30Dias: {
      janela: melhorJanela,
      turnos: melhorMetricas.turnos,
      horas: melhorMetricas.horas,
      receitaHora: melhorMetricas.receitaHora,
      custoHora: melhorMetricas.custoHora,
      lucroHora: melhorMetricas.lucroHora,
      ganhoVsMedia,
      insight: insightHorario,
    },
  };
}

// =============================================================================
// FINANCEIRO (mês específico)
// =============================================================================

export async function getFinancialDataByMonth(mesAlvo: string, veiculoId?: number): Promise<FinancialMonthData> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);

  const rows = await db.getAllAsync<FinancialShiftRow>(`
    SELECT s.id, s.start_time AS date, s.work_activity AS activity, s.session_kind AS kind,
      s.end_km - s.start_km AS distance, r.platform,
      COALESCE(SUM(r.amount), 0) AS amount,
      SUM(CASE WHEN r.id IS NULL THEN 0 ELSE COALESCE(r.ride_count, 1) END) AS quantity
    FROM shifts s LEFT JOIN rides r ON r.shift_id = s.id
    WHERE s.end_time IS NOT NULL AND s.lifecycle_state <> 'discarded'
      AND strftime('%Y-%m', s.start_time, 'localtime') = ?
      AND (? IS NULL OR s.veiculo_id = ?)
    GROUP BY s.id, r.platform
    ORDER BY s.start_time DESC, s.id DESC, r.platform
  `, [mesAlvo, vehicleId, vehicleId]);
  const shifts = summarizeFinancialShifts(rows);

  const expenses = await db.getAllAsync<ExpenseForExtract>(`
    SELECT id, date, amount, category as description, description as details, is_personal
    FROM expenses
    WHERE strftime('%Y-%m', date, 'localtime') = ?
      AND (? IS NULL OR veiculo_id = ?)
  `, [mesAlvo, vehicleId, vehicleId]);

  const fuelLogs = await db.getAllAsync<FuelLogSummary>(`
    SELECT id, date, COALESCE(total_paid,0) AS amount, total_paid IS NULL AS price_pending,
      CASE WHEN source='Eletricidade' THEN 'Recarga elétrica' ELSE 'Abastecimento' END AS description,
      COALESCE(source,'Combustível não confirmado') || ' • ' || quantity ||
      CASE source WHEN 'Eletricidade' THEN ' kWh' WHEN 'GNV' THEN ' m³' ELSE ' L' END ||
      COALESCE(' • ' || charging_site,'') ||
      CASE WHEN total_paid IS NULL THEN ' • Valor pendente' WHEN total_paid=0 THEN ' • Gratuita' ELSE '' END AS details
    FROM energy_history
    WHERE strftime('%Y-%m', date, 'localtime') = ?
      AND (? IS NULL OR veiculo_id = ?)
  `, [mesAlvo, vehicleId, vehicleId]);

  const platformTotals = await db.getAllAsync<PlatformTotal>(`
    SELECT r.platform, SUM(r.amount) as total
    FROM rides r
    INNER JOIN shifts s ON s.id = r.shift_id
    WHERE s.lifecycle_state <> 'discarded' AND strftime('%Y-%m', r.timestamp, 'localtime') = ?
      AND (? IS NULL OR s.veiculo_id = ?)
    GROUP BY r.platform
    ORDER BY total DESC
  `, [mesAlvo, vehicleId, vehicleId]);

  return { shifts, expenses, fuelLogs, platformTotals };
}

// =============================================================================
// LUCRATIVIDADE (métricas agrupadas por data)
// =============================================================================

/** Receita agrupada por dia no mês (via rides.timestamp) */
export async function getReceitaPorDia(mesAlvo: string, veiculoId?: number): Promise<{ date: string; total: number }[]> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  const rows = await db.getAllAsync<{ date: string; total: number }>(
    `SELECT date(r.timestamp, 'localtime') as date, SUM(r.amount) as total
     FROM rides r
     INNER JOIN shifts s ON s.id = r.shift_id
     WHERE s.lifecycle_state <> 'discarded' AND strftime('%Y-%m', r.timestamp, 'localtime') = ?
       AND (? IS NULL OR s.veiculo_id = ?)
     GROUP BY date(r.timestamp, 'localtime')
     ORDER BY date`,
    [mesAlvo, vehicleId, vehicleId]
  );
  return rows;
}

/** Gastos de carro (combustível + despesas não pessoais) por dia */
export async function getGastosCarroPorDia(mesAlvo: string, veiculoId?: number): Promise<{ date: string; total: number }[]> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  const fuelRows = await db.getAllAsync<{ date: string; total: number }>(
    `SELECT date(date, 'localtime') as date, COALESCE(SUM(total_paid),0) as total
     FROM energy_history
     WHERE strftime('%Y-%m', date, 'localtime') = ?
       AND (? IS NULL OR veiculo_id = ?)
     GROUP BY date(date, 'localtime')
     ORDER BY date`,
    [mesAlvo, vehicleId, vehicleId]
  );
  const expRows = await db.getAllAsync<{ date: string; total: number }>(
    `SELECT date(date, 'localtime') as date, SUM(amount) as total
     FROM expenses
     WHERE strftime('%Y-%m', date, 'localtime') = ? AND (is_personal = 0 OR is_personal IS NULL)
       AND (? IS NULL OR veiculo_id = ?)
     GROUP BY date(date, 'localtime')
     ORDER BY date`,
    [mesAlvo, vehicleId, vehicleId]
  );
  const fuelMap = new Map(fuelRows.map(r => [r.date, r.total]));
  const expMap = new Map(expRows.map(r => [r.date, r.total]));
  const allDates = new Set([...fuelMap.keys(), ...expMap.keys()]);
  return Array.from(allDates)
    .sort()
    .map(date => ({
      date,
      total: (fuelMap.get(date) ?? 0) + (expMap.get(date) ?? 0)
    }));
}

/** Gastos pessoais por dia */
export async function getGastosPessoaisPorDia(mesAlvo: string, veiculoId?: number): Promise<{ date: string; total: number }[]> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  const rows = await db.getAllAsync<{ date: string; total: number }>(
    `SELECT date(date, 'localtime') as date, SUM(amount) as total
     FROM expenses
     WHERE strftime('%Y-%m', date, 'localtime') = ? AND is_personal = 1
       AND (? IS NULL OR veiculo_id = ?)
     GROUP BY date(date, 'localtime')
     ORDER BY date`,
    [mesAlvo, vehicleId, vehicleId]
  );
  return rows;
}

/** Métricas consolidadas por dia para o mês */
export async function getMetricasLucratividadePorDia(mesAlvo: string, veiculoId?: number): Promise<MetricaDiaria[]> {
  const [receitas, gastosCarro, gastosPessoais] = await Promise.all([
    getReceitaPorDia(mesAlvo, veiculoId),
    getGastosCarroPorDia(mesAlvo, veiculoId),
    getGastosPessoaisPorDia(mesAlvo, veiculoId)
  ]);

  const receitaMap = new Map(receitas.map(r => [r.date, r.total]));
  const gastosCarroMap = new Map(gastosCarro.map(g => [g.date, g.total]));
  const gastosPessoaisMap = new Map(gastosPessoais.map(g => [g.date, g.total]));

  const allDates = new Set([
    ...receitaMap.keys(),
    ...gastosCarroMap.keys(),
    ...gastosPessoaisMap.keys()
  ]);

  return Array.from(allDates)
    .sort()
    .map(date => {
      const rec = receitaMap.get(date) ?? 0;
      const gc = gastosCarroMap.get(date) ?? 0;
      const gp = gastosPessoaisMap.get(date) ?? 0;
      const lucroOp = rec - gc;
      const saldoCaixa = lucroOp - gp;
      const dia = parseInt(date.split('-')[2], 10);
      return {
        date,
        dia,
        receita: rec,
        gastosCarro: gc,
        gastosPessoais: gp,
        lucroOperacional: lucroOp,
        saldoCaixa
      };
    });
}

/** Gera lista de meses YYYY-MM (mês atual e N-1 anteriores) */
function gerarMesesRecentes(quantidadeMeses: number): string[] {
  const meses: string[] = [];
  const hoje = new Date();
  for (let i = quantidadeMeses - 1; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const mes = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}`;
    meses.push(mes);
  }
  return meses;
}

/** Métricas consolidadas por mês (últimos N meses) */
export async function getMetricasLucratividadePorMes(quantidadeMeses: number, veiculoId?: number): Promise<MetricaMensal[]> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  const meses = gerarMesesRecentes(quantidadeMeses);
  const result: MetricaMensal[] = [];

  for (const mes of meses) {
    const [recRes, fuelRes, expCarroRes, expPessoalRes] = await Promise.all([
      db.getAllAsync<{ total: number }>(
        `SELECT COALESCE(SUM(r.amount), 0) as total FROM rides r
         INNER JOIN shifts s ON s.id = r.shift_id
         WHERE s.lifecycle_state <> 'discarded' AND strftime('%Y-%m', r.timestamp, 'localtime') = ?
           AND (? IS NULL OR s.veiculo_id = ?)`,
        [mes, vehicleId, vehicleId]
      ),
      db.getAllAsync<{ total: number }>(
        `SELECT COALESCE(SUM(total_paid), 0) as total FROM energy_history
         WHERE strftime('%Y-%m', date, 'localtime') = ?
           AND (? IS NULL OR veiculo_id = ?)`,
        [mes, vehicleId, vehicleId]
      ),
      db.getAllAsync<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0) as total FROM expenses
         WHERE strftime('%Y-%m', date, 'localtime') = ? AND (is_personal = 0 OR is_personal IS NULL)
           AND (? IS NULL OR veiculo_id = ?)`,
        [mes, vehicleId, vehicleId]
      ),
      db.getAllAsync<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0) as total FROM expenses
         WHERE strftime('%Y-%m', date, 'localtime') = ? AND is_personal = 1
           AND (? IS NULL OR veiculo_id = ?)`,
        [mes, vehicleId, vehicleId]
      )
    ]);

    const receita = recRes[0]?.total ?? 0;
    const combustivel = fuelRes[0]?.total ?? 0;
    const despesasCarro = expCarroRes[0]?.total ?? 0;
    const gastosPessoais = expPessoalRes[0]?.total ?? 0;
    const gastosCarro = combustivel + despesasCarro;
    const lucroOperacional = receita - gastosCarro;
    const saldoCaixa = lucroOperacional - gastosPessoais;

    const [ano, m] = mes.split('-');
    const mesFormatado = new Date(parseInt(ano, 10), parseInt(m, 10) - 1, 1)
      .toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });

    result.push({
      mes,
      mesFormatado,
      receita,
      gastosCarro,
      gastosPessoais,
      lucroOperacional,
      saldoCaixa
    });
  }

  return result;
}

/** Dados completos para a tela de Lucratividade */
export async function getLucratividadeData(
  mesAlvo: string,
  opts?: { incluirMesesAnteriores?: number; veiculoId?: number }
): Promise<LucratividadeData> {
  const [metricasPorDia, metricasPorMes] = await Promise.all([
    getMetricasLucratividadePorDia(mesAlvo, opts?.veiculoId),
    getMetricasLucratividadePorMes(opts?.incluirMesesAnteriores ?? 6, opts?.veiculoId)
  ]);

  const receita = metricasPorDia.reduce((acc, m) => acc + m.receita, 0);
  const gastosCarro = metricasPorDia.reduce((acc, m) => acc + m.gastosCarro, 0);
  const gastosPessoais = metricasPorDia.reduce((acc, m) => acc + m.gastosPessoais, 0);
  const lucroOperacional = receita - gastosCarro;
  const saldoCaixa = lucroOperacional - gastosPessoais;

  return {
    metricasPorDia,
    metricasPorMes,
    resumoMes: {
      receita,
      gastosCarro,
      gastosPessoais,
      lucroOperacional,
      saldoCaixa
    }
  };
}

/** Insight de melhor/pior janela (dia+periodo) baseado em R$/hora por turno */
export async function getHeatmapInsightByMonth(mesAlvo: string, veiculoId?: number): Promise<HeatmapInsight | null> {
  const db = await getDb();
  const vehicleId = await resolveVehicleId(veiculoId);
  const rows = await db.getAllAsync<{
    start_time: string;
    end_time: string;
    total: number;
  }>(
    `SELECT s.start_time, s.end_time, COALESCE(SUM(r.amount), 0) as total
     FROM shifts s
     LEFT JOIN rides r ON r.shift_id = s.id
     WHERE s.end_time IS NOT NULL AND s.lifecycle_state <> 'discarded' AND strftime('%Y-%m', s.start_time, 'localtime') = ?
       AND (? IS NULL OR s.veiculo_id = ?)
     GROUP BY s.id
     HAVING total > 0`,
    [mesAlvo, vehicleId, vehicleId]
  );

  if (!rows.length) return null;

  const semana = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  const agregados = new Map<string, { receita: number; horas: number }>();

  for (const row of rows) {
    const start = new Date(row.start_time);
    const end = new Date(row.end_time);
    const horas = Math.max((end.getTime() - start.getTime()) / 36e5, 0.25);
    const dia = semana[start.getDay()];
    const h = start.getHours();
    const periodo = h < 6 ? 'madrugada' : h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite';
    const chave = `${dia}-${periodo}`;

    const atual = agregados.get(chave) ?? { receita: 0, horas: 0 };
    atual.receita += row.total;
    atual.horas += horas;
    agregados.set(chave, atual);
  }

  let melhor: { key: string; valor: number } | null = null;
  let pior: { key: string; valor: number } | null = null;

  for (const [key, val] of agregados.entries()) {
    const media = val.horas > 0 ? val.receita / val.horas : 0;
    if (!melhor || media > melhor.valor) melhor = { key, valor: media };
    if (!pior || media < pior.valor) pior = { key, valor: media };
  }

  if (!melhor || !pior) return null;

  const delta = Math.max(melhor.valor - pior.valor, 0);
  const insightText = `Historicamente, ${pior.key.replace('-', ' ')} rende R$ ${delta.toFixed(2)}/h a menos que ${melhor.key.replace('-', ' ')}.`;

  return {
    bestWindow: melhor.key,
    worstWindow: pior.key,
    bestAvgPerHour: melhor.valor,
    worstAvgPerHour: pior.valor,
    insightText
  };
}

// =============================================================================
// RESET
// =============================================================================

export async function resetFinancialData(): Promise<void> {
  const db = await getDb();
  await db.execAsync('BEGIN TRANSACTION;');
  try {
    await db.execAsync(`
      DELETE FROM trip_gps_retention;
      DELETE FROM rides;
      DELETE FROM shifts;
      DELETE FROM energy_logs;
      DELETE FROM fuel_logs;
      DELETE FROM expenses;
    `);
    await db.execAsync('COMMIT;');
  } catch (error) {
    await db.execAsync('ROLLBACK;');
    throw error;
  }
}

/** Reset completo: limpa todas as tabelas e recria a base limpa ou populada com os mocks vigentes */
export async function resetFullDatabase(options?: { seedMocks?: boolean }): Promise<void> {
  if (options?.seedMocks) {
    const { seedThreeVehiclesSixMonths } = await import('./seed');
    await seedThreeVehiclesSixMonths();
    return;
  }

  const db = await getDb();
  await db.execAsync('PRAGMA foreign_keys = OFF;');
  await db.execAsync('BEGIN TRANSACTION;');
  try {
    await db.execAsync(`
      DELETE FROM trip_gps_retention;
      DELETE FROM rides;
      DELETE FROM shifts;
      DELETE FROM energy_logs;
      DELETE FROM fuel_logs;
      DELETE FROM expenses;
      DELETE FROM maintenance_reminders;
      DELETE FROM fixed_costs;
      DELETE FROM vehicles;
      DELETE FROM settings;
      DELETE FROM db_version;
    `);
    await db.execAsync(`
      INSERT OR REPLACE INTO db_version (id, version) VALUES (1, 10);
      INSERT OR IGNORE INTO settings (key, value) VALUES ('meta_mensal', '4000');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('consumo_estimado', '10.0');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('custo_previsto', '0.30');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('recommendation_min_turns_window', '3');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('mei_enabled', '1');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('mei_tax_rate', '0.06');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('backup_last_exported_at', '');

      INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('IPVA', 0, 1);
      INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('Seguro', 0, 1);
      INSERT OR IGNORE INTO fixed_costs (name, annual_amount, enabled) VALUES ('Financiamento', 0, 1);
    `);
    await db.execAsync('COMMIT;');
  } catch (error) {
    await db.execAsync('ROLLBACK;');
    throw error;
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }
}

// =============================================================================
// EXPORT BACKUP
// =============================================================================

export async function exportDatabaseBackup(): Promise<string> {
  const db = await getDb();
  const tables: Record<string, unknown[]> = {};

  for (const tableName of TABLE_NAMES) {
    tables[tableName] = await db.getAllAsync(`SELECT * FROM ${tableName}`);
  }

  const backup: DatabaseBackup = {
    exportedAt: new Date().toISOString(),
    version: BACKUP_VERSION,
    tables,
  };

  const json = JSON.stringify(backup, null, 2);
  const fileName = `gestormotorista-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const FileSystem = await import('expo-file-system/legacy');
  const Sharing = await import('expo-sharing');

  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
  const filePath = `${dir}${fileName}`;
  await FileSystem.writeAsStringAsync(filePath, json, { encoding: 'utf8' });

  const isAvailable = await Sharing.isAvailableAsync();
  if (!isAvailable) {
    throw new Error('Compartilhamento não disponível neste dispositivo.');
  }

  await Sharing.shareAsync(filePath, {
    mimeType: 'application/json',
    dialogTitle: 'Exportar backup - Gestor Motorista',
  });

  await saveSetting('backup_last_exported_at', backup.exportedAt);

  return filePath;
}

export async function importDatabaseBackup(backupJson: string): Promise<void> {
  let parsed: DatabaseBackup;
  try {
    const raw = JSON.parse(backupJson) as unknown;
    parsed = validateBackupOrThrow(raw);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error('Backup invalido: JSON mal formatado.');
    }
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Backup invalido: arquivo mal formatado ou incompatível com esta versão.');
  }

  const db = await getDb();

  // Ordem reversa para evitar quebra de foreign keys ao deletar
  const DELETE_ORDER = [
    'trip_gps_retention',
    'rides',
    'shifts',
    'fuel_logs',
    'energy_logs',
    'expenses',
    'maintenance_reminders',
    'fixed_costs',
    'vehicles',
    'settings',
    'db_version',
  ];

  // Ordem sequencial garantida de dependência ao inserir
  const INSERT_ORDER = [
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
  ];

  await db.execAsync('PRAGMA foreign_keys = OFF;');
  await db.execAsync('BEGIN TRANSACTION;');

  try {
    for (const table of DELETE_ORDER) {
      await db.execAsync(`DELETE FROM ${table};`);
    }

    for (const table of INSERT_ORDER) {
      const rows = (parsed.tables[table] ?? []) as Array<Record<string, unknown>>;
      for (const row of rows) {
        const keys = Object.keys(row);
        if (!keys.length) continue;

        const placeholders = keys.map(() => '?').join(', ');
        const columns = keys.join(', ');
        const values = keys.map((k) => row[k] as SQLite.SQLiteBindValue);
        await db.runAsync(
          `INSERT INTO ${table} (${columns}) VALUES (${placeholders})`,
          values
        );
      }
    }

    // Se o backup veio sem veículos (v4 ou v5 legado), sintetiza o veículo baseado nos settings restaurados
    const vehicleCount = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM vehicles;');
    if ((vehicleCount?.n ?? 0) === 0) {
      const settings = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
      const map = settings.reduce<Record<string, string>>((acc, row) => ({ ...acc, [row.key]: row.value }), {});
      const result = await db.runAsync(
        `INSERT INTO vehicles (
          vehicle_type, car_function, car_fuel, car_model, car_plate, car_year,
          km_atual, consumo_estimado, work_platforms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          map.vehicle_type || 'carros',
          map.car_function || 'trabalho',
          map.car_fuel || 'Flex (Gasolina/Álcool)',
          map.car_model || 'Veículo Principal',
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
        "INSERT OR REPLACE INTO settings (key, value) VALUES ('active_vehicle_id', ?)",
        [String(vehicleId)]
      );
      await db.runAsync('UPDATE shifts SET veiculo_id = ? WHERE veiculo_id IS NULL', [vehicleId]);
      await db.runAsync('UPDATE fuel_logs SET veiculo_id = ? WHERE veiculo_id IS NULL', [vehicleId]);
      await db.runAsync('UPDATE expenses SET veiculo_id = ? WHERE veiculo_id IS NULL', [vehicleId]);
      await db.runAsync('UPDATE maintenance_reminders SET veiculo_id = ? WHERE veiculo_id IS NULL', [vehicleId]);
    } else {
      // Garante que active_vehicle_id aponta para um veículo válido existente
      const activeSetting = await db.getFirstAsync<{ value: string }>(
        "SELECT value FROM settings WHERE key = 'active_vehicle_id'"
      );
      const activeId = activeSetting ? parseInt(activeSetting.value, 10) : null;
      const valid = activeId
        ? await db.getFirstAsync<{ id: number }>('SELECT id FROM vehicles WHERE id = ?', [activeId])
        : null;

      if (!valid) {
        const first = await db.getFirstAsync<{ id: number }>('SELECT id FROM vehicles ORDER BY id ASC LIMIT 1');
        if (first) {
          await db.runAsync(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('active_vehicle_id', ?)",
            [String(first.id)]
          );
        }
      }
    }

    // Garante flags essenciais
    await db.runAsync("INSERT OR REPLACE INTO db_version (id, version) VALUES (1, 6)");
    await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('onboarding_completed', '1')");
    await db.runAsync(
      "INSERT OR REPLACE INTO settings (key, value) VALUES ('backup_last_exported_at', ?)",
      [parsed.exportedAt ?? new Date().toISOString()]
    );

    await db.execAsync('COMMIT;');
  } catch (error) {
    await db.execAsync('ROLLBACK;');
    throw error;
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }

  // Os backups existentes (v4-v6) não possuem capture_mode/lifecycle_state.
  // Reconstitui conservadoramente os metadados sem reinterpretar históricos.
  const { reconcileTrackingSessionsAfterBackupRestore } = await import('./initialize');
  await reconcileTrackingSessionsAfterBackupRestore();
}

// =============================================================================
// TRACKING & JANELAS DE BLOQUEIO (BLACKOUTS)
// =============================================================================

export async function getTrackingAutoEnabled(): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'tracking_auto_enabled' AND EXISTS (SELECT 1 FROM vehicles WHERE ${availableVehicle})`
  );
  return row?.value === '1';
}

export async function setTrackingAutoEnabled(enabled: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR REPLACE INTO settings (key, value) VALUES ('tracking_auto_enabled', ?)",
    [enabled ? '1' : '0']
  );
}

export async function getTrackingBlackouts(): Promise<TrackingBlackout[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: number;
    start_time: string;
    end_time: string;
    days_of_week: string;
    enabled: number;
    created_at: string;
  }>('SELECT * FROM tracking_blackouts ORDER BY id ASC');

  return rows.map((r) => {
    let days: number[] = [];
    try {
      days = JSON.parse(r.days_of_week);
      if (!Array.isArray(days)) days = [];
    } catch {
      days = [];
    }
    return {
      id: r.id,
      start_time: r.start_time,
      end_time: r.end_time,
      days_of_week: days,
      enabled: Boolean(r.enabled),
      created_at: r.created_at,
    };
  });
}

export async function insertTrackingBlackout(input: TrackingBlackoutInput): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    'INSERT INTO tracking_blackouts (start_time, end_time, days_of_week, enabled, created_at) VALUES (?, ?, ?, ?, ?)',
    [
      input.start_time,
      input.end_time,
      JSON.stringify(input.days_of_week),
      input.enabled === false ? 0 : 1,
      new Date().toISOString(),
    ]
  );
  return res.lastInsertRowId;
}

export async function updateTrackingBlackout(
  id: number,
  input: Partial<TrackingBlackoutInput>
): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const params: (string | number)[] = [];

  if (input.start_time !== undefined) {
    sets.push('start_time = ?');
    params.push(input.start_time);
  }
  if (input.end_time !== undefined) {
    sets.push('end_time = ?');
    params.push(input.end_time);
  }
  if (input.days_of_week !== undefined) {
    sets.push('days_of_week = ?');
    params.push(JSON.stringify(input.days_of_week));
  }
  if (input.enabled !== undefined) {
    sets.push('enabled = ?');
    params.push(input.enabled ? 1 : 0);
  }

  if (sets.length === 0) return;
  params.push(id);
  await db.runAsync(`UPDATE tracking_blackouts SET ${sets.join(', ')} WHERE id = ?`, params);
}

export async function toggleTrackingBlackout(id: number, enabled: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE tracking_blackouts SET enabled = ? WHERE id = ?', [enabled ? 1 : 0, id]);
}

export async function deleteTrackingBlackout(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM tracking_blackouts WHERE id = ?', [id]);
}
