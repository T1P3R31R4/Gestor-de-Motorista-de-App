import { logger } from '@/utils/logger';
import { getDatabase } from './connection';
import { generateMockBackup } from './mockSeedGenerator';
import { importDatabaseBackup } from './services';

/**
 * Semeia o banco de dados com a simulação completa de 3 veículos e 6 meses de histórico:
 * 1. Carro Elétrico de Passeio (BYD Dolphin Plus)
 * 2. Carro a Gasolina de Trabalho (Chevrolet Onix Plus com Uber, 99 e SPX)
 * 3. Motocicleta de Passeio (Honda CB 500F)
 */
export async function seedThreeVehiclesSixMonths(): Promise<void> {
  try {
    logger.info({ context: 'Database.seedThreeVehiclesSixMonths', message: 'Iniciando seed de 3 veículos e 6 meses.' });
    const mock = generateMockBackup();
    await importDatabaseBackup(JSON.stringify(mock));
    logger.info({ context: 'Database.seedThreeVehiclesSixMonths', message: 'Seed concluído com sucesso.' });
  } catch (error) {
    logger.error({ context: 'Database.seedThreeVehiclesSixMonths', message: 'Falha no seed de 3 veículos.', error });
    throw error;
  }
}

export async function seedDatabase() {
  const db = await getDatabase();

  // Verifica se já tem dados para não duplicar (Se tiver shifts, aborta)
  const check = await db.getFirstAsync<{ count: number }>('SELECT count(*) as count FROM shifts');
  if (check && check.count > 0) {
    logger.info({ context: 'Database.seed', message: 'Seed cancelado: banco já possui dados.' });
    return;
  }

  return seedThreeVehiclesSixMonths();
}
