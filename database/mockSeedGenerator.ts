import { BACKUP_VERSION, type DatabaseBackup } from '../utils/backupValidation';
import { WORK_ACTIVITIES_KEY } from '../utils/workActivities';

import { tripRetentionDeadlines } from '../utils/tripRetentionRules';

const dayMs = 86400000;
const passengers = 'Transporte de passageiros por aplicativo';
const delivery = 'Entregas por aplicativo';
const money = (value: number) => Math.round(value * 100) / 100;

// Amostra sintética perto do Centro de Pelotas. Duas sequências observadas,
// uma parada de dois minutos e uma lacuna com mudança de posição.
function demoRoute(start: number) {
  const samples = [
    [0, -31.7630, -52.3420], [12, -31.7630, -52.3411], [24, -31.7630, -52.3402],
    [36, -31.7623, -52.3402], [48, -31.7616, -52.3402], [98, -31.7616, -52.3402],
    [148, -31.7616, -52.3402], [178, -31.7616, -52.3402], [190, -31.7609, -52.3402],
    [310, -31.7570, -52.3370], [322, -31.7570, -52.3361], [334, -31.7563, -52.3361],
  ];
  return JSON.stringify(samples.map(([seconds, latitude, longitude]) => ({
    latitude, longitude, timestamp: start + seconds * 1000, accuracy: 6,
  })));
}

export function generateMockBackup(referenceDateStr = new Date().toISOString()): DatabaseBackup {
  const now = new Date(referenceDateStr);
  const first = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const settings = [
    ['active_vehicle_id', '2'], ['meta_mensal', '5500'], ['driver_name', 'Demonstração PD2'],
    ['onboarding_completed', '1'], ['energy_reserve_2', '0.30'], ['energy_reserve_1', '0.22'],
    [WORK_ACTIVITIES_KEY, JSON.stringify([passengers, delivery])],
  ].map(([key, value]) => ({ key, value }));
  const vehicles = [
    { id: 1, vehicle_type: 'carros', car_function: 'trabalho', car_fuel: 'Elétrico', car_model: 'BYD Dolphin',
      car_plate: 'DEM1A01', consumo_estimado: 16, km_atual: 18800, work_platforms: JSON.stringify(['Uber', '99', 'iFood']) },
    { id: 2, vehicle_type: 'carros', car_function: 'trabalho', car_fuel: 'Gasolina', car_model: 'Chevrolet Onix Plus',
      car_plate: 'DEM2A02', consumo_estimado: 12, km_atual: 42000, work_platforms: JSON.stringify(['Uber', '99']) },
    { id: 3, vehicle_type: 'motos', car_function: 'passeio', car_fuel: 'Gasolina', car_model: 'Honda CG 160',
      car_plate: 'DEM3A03', consumo_estimado: 36, km_atual: 7800, work_platforms: null },
  ].map(v => ({ ...v, created_at: first.toISOString() }));
  type Rows = Record<string, string | number | null>[];
  const shifts: Rows = [], rides: Rows = [], fuel_logs: Rows = [], energy_logs: Rows = [];
  const expenses: Rows = [], maintenance_reminders: Rows = [], trip_gps_retention: Rows = [];
  let lastFill = vehicles[1].km_atual;
  let lastCharge = vehicles[0].km_atual;
  const sessions = new Map<number, number>();
  let latestCharge: Rows[number] | undefined;

  for (let date = new Date(first); date <= now; date.setDate(date.getDate() + 1)) {
    for (const v of [vehicles[1], vehicles[0], vehicles[2]]) {
      const weekday = date.getDay();
      const personal = v.id === 3;
      const electric = v.id === 1;
      if (personal && weekday === 0) continue;
      const start = new Date(date);
      start.setHours(personal ? 18 : electric ? 13 : 7, 0, 0, 0);
      const minutes = personal ? 25 + weekday : electric ? 100 + weekday * 4 : 135 + weekday * 6;
      const end = new Date(start.getTime() + minutes * 60000);
      if (end > now) continue;
      const time = end.toISOString();
      const recent = now.getTime() - end.getTime() < 7 * dayMs;
      const index = (sessions.get(v.id) ?? 0) + 1;
      sessions.set(v.id, index);
      const km = personal ? 10 + weekday : electric ? 40 + weekday * 2 : 48 + (weekday % 3) * 12;
      const startKm = v.km_atual;
      v.km_atual += km;
      const shiftId = shifts.length + 1;
      const activity = personal ? null : electric && weekday % 2 === 0 ? delivery : passengers;
      const route = recent ? demoRoute(start.getTime()) : null;
      shifts.push({ id: shiftId, start_time: start.toISOString(), end_time: time,
        start_km: startKm, end_km: v.km_atual, total_breaks: 0, veiculo_id: v.id, vehicle_id: v.id,
        car_function: v.car_function, work_activity: activity, capture_mode: personal ? 'automatic' : 'manual',
        session_kind: personal ? 'trip' : 'work_shift', status: 'completed', lifecycle_state: 'completed', route_polyline: route });
      if (!personal) {
        const count = electric ? 4 : 6;
        for (let n = 0; n < count; n++) {
          rides.push({ id: rides.length + 1, shift_id: shiftId, platform: activity === delivery ? 'iFood' : n % 2 ? '99' : 'Uber',
            amount: money(13.5 + (index + n * 3) % 14 + n * 0.15), ride_count: 1,
            timestamp: new Date(start.getTime() + (n + 1) * minutes * 60000 / count).toISOString() });
        }
      } else if (route) {
        const deadlines = tripRetentionDeadlines(time);
        trip_gps_retention.push({ shift_id: shiftId, classified_at: time, raw_gps_json: route,
          raw_expires_at: deadlines.rawExpiresAt,
          route_expires_at: deadlines.routeExpiresAt });
      }
      if (v.id === 2 && index % 4 === 0) {
        const liters = (v.km_atual - lastFill) / 12;
        fuel_logs.push({ id: fuel_logs.length + 1, veiculo_id: v.id, date: time, current_km: v.km_atual,
          liters, price_per_liter: 6, total_paid: liters * 6, fuel_type: 'Gasolina', is_full_tank: 1 });
        lastFill = v.km_atual;
      }
      if (electric && index % 3 === 0) {
        const quantity = money((v.km_atual - lastCharge) * 0.16);
        const site = ['Casa', 'Eletroposto', 'Trabalho'][index / 3 % 3];
        latestCharge = { id: energy_logs.length + 1, veiculo_id: v.id, date: time, current_km: v.km_atual,
          source: 'Eletricidade', quantity, charging_site: site, is_full_tank: 0,
          total_paid: money(quantity * (site === 'Casa' ? 0.90 : site === 'Trabalho' ? 0 : 1.80)) };
        energy_logs.push(latestCharge);
        lastCharge = v.km_atual;
      }
      if (date.getDate() === 1 && !personal) {
        expenses.push({ id: expenses.length + 1, veiculo_id: v.id, date: time, category: 'Lavagem',
          amount: electric ? 38 : 45, description: 'Lavagem do veículo de trabalho', is_personal: 0 });
      }
      if (index % (personal ? 24 : 60) === 1) {
        const item = electric ? 'Rodízio de pneus' : 'Troca de óleo';
        expenses.push({ id: expenses.length + 1, veiculo_id: v.id, date: time, category: 'Manutenção',
          amount: electric ? 120 : personal ? 64 : 205, description: item, is_personal: personal ? 1 : 0 });
        maintenance_reminders[v.id - 1] = { id: v.id, veiculo_id: v.id, title: item,
          item_code: electric ? 'tires' : 'oil', last_km: v.km_atual, interval_km: personal ? 3000 : 5000,
          last_date: time.slice(0, 10), interval_days: 180, notes: 'Serviço registrado na simulação PD2' };
      }
    }
  }
  if (latestCharge) latestCharge.total_paid = null;
  // Últimas viagens automáticas da moto permitem classificar e restaurar no aparelho.
  const trips = shifts.filter(s => s.session_kind === 'trip');
  const pending = trips[trips.length - 1];
  const discarded = trips[trips.length - 2];
  Object.assign(pending, { status: 'pending', lifecycle_state: 'pending_review' });
  Object.assign(discarded, { status: 'discarded', lifecycle_state: 'discarded', deleted_at: now.toISOString(),
    trash_expires_at: new Date(now.getTime() + 7 * dayMs).toISOString(),
    restore_status: 'pending', restore_lifecycle_state: 'pending_review' });

  return { version: BACKUP_VERSION, exportedAt: now.toISOString(), tables: {
    db_version: [{ id: 1, version: 12 }], settings, vehicles, shifts, rides, expenses, fuel_logs, energy_logs,
    maintenance_reminders, trip_gps_retention: trip_gps_retention.filter(r => r.shift_id !== pending.id && r.shift_id !== discarded.id),
    fixed_costs: [{ id: 1, name: 'Seguro', annual_amount: 2400, enabled: 1 },
      { id: 2, name: 'IPVA', annual_amount: 1800, enabled: 1 }],
  } };
}
