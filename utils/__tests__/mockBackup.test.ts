import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { validateBackupOrThrow, BACKUP_VERSION, SUPPORTED_BACKUP_VERSIONS } from '@/utils/backupValidation';

describe('Mock Backup Simulation', () => {
  it('validates the generated 3-vehicles 6-months mock backup against system schema', () => {
    const filePath = path.join(__dirname, '..', '..', 'assets', 'mock-backup-3veiculos-6meses.json');
    expect(fs.existsSync(filePath)).toBe(true);

    const content = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(content);

    const validated = validateBackupOrThrow(parsed);
    // Este mock foi gerado na V6 e deve continuar importável na V7.
    expect(parsed.version).toBe(6);
    expect(BACKUP_VERSION).toBe(7);
    expect(SUPPORTED_BACKUP_VERSIONS).toContain(parsed.version);
    expect(validated.version).toBe(6);
    expect(validated.tables.trip_gps_retention).toEqual([]);
    expect(validated.tables.vehicles.length).toBe(3);

    // Checar veículos
    const vehicles = validated.tables.vehicles as Array<Record<string, unknown>>;
    const eletrico = vehicles.find((v) => v.car_fuel === 'Elétrico');
    const trabalho = vehicles.find((v) => v.car_function === 'trabalho');
    const moto = vehicles.find((v) => v.vehicle_type === 'motos');

    expect(eletrico).toBeDefined();
    expect(eletrico?.car_function).toBe('passeio');

    expect(trabalho).toBeDefined();
    expect(trabalho?.car_function).toBe('trabalho');
    expect(trabalho?.work_platforms).toContain('Uber');
    expect(trabalho?.work_platforms).toContain('99');
    expect(trabalho?.work_platforms).toContain('Shopee (SPX)');

    expect(moto).toBeDefined();
    expect(moto?.car_function).toBe('passeio');

    // Checar turnos do carro de trabalho
    const shifts = validated.tables.shifts as Array<Record<string, unknown>>;
    expect(shifts.length).toBeGreaterThan(100);

    // Checar corridas
    const rides = validated.tables.rides as Array<Record<string, unknown>>;
    expect(rides.length).toBeGreaterThan(1500);

    // Checar lembretes de manutenção por veículo
    const reminders = validated.tables.maintenance_reminders as Array<Record<string, unknown>>;
    expect(reminders.some((r) => r.veiculo_id === 1)).toBe(true);
    expect(reminders.some((r) => r.veiculo_id === 2)).toBe(true);
    expect(reminders.some((r) => r.veiculo_id === 3)).toBe(true);
  });
});
