import { logger } from '@/utils/logger';
import * as SQLite from 'expo-sqlite';

export async function seedDatabase() {
  const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

  // Verifica se já tem dados para não duplicar (Se tiver rides, aborta)
  const check = await db.getFirstAsync<{ count: number }>('SELECT count(*) as count FROM shifts');
  if (check && check.count > 0) {
    logger.info({ context: 'Database.seed', message: 'Seed cancelado: banco já possui dados.' });
    return;
  }

  logger.info({ context: 'Database.seed', message: 'Iniciando seed de dados.' });

  const START_KM = 96345;
  const MONTHS_TO_SIMULATE = 6;
  const DAILY_HOURS = 9;
  const CAR_TANK_CAPACITY = 55; // Tanque do Gol
  const KM_PER_LITER = 10.5; // Média urbana com ar ligado
  const GAS_PRICE_AVG = 5.89;

  let currentKm = START_KM;
  let currentFuel = CAR_TANK_CAPACITY * 0.5; // Começa com meio tanque

  // Data de início (6 meses atrás)
  let currentDate = new Date();
  currentDate.setMonth(currentDate.getMonth() - MONTHS_TO_SIMULATE);

  // Transação única para ser MUITO rápido
  await db.execAsync('BEGIN TRANSACTION;');

  try {
    // 1. Configurar Manutenções Iniciais (Resetar para o dia que ele começou)
    // Atualiza os lembretes para dizer que a última troca foi no KM inicial
    await db.runAsync(`
      UPDATE maintenance_reminders SET last_km = ? WHERE id IN (1, 2, 3)
    `, [START_KM]);

    // Atualiza intervalo da correia (id 3) para 50k (Gol 1.0 uso severo)
    await db.runAsync(`UPDATE maintenance_reminders SET interval_km = 50000 WHERE id = 3`);

    // 2. Loop dos Dias (6 Meses)
    const today = new Date();

    while (currentDate < today) {
      // Pula 1 dia na semana (descanso aleatório, geralmente terça ou domingo)
      const dayOfWeek = currentDate.getDay();
      if (Math.random() > 0.85) {
        currentDate.setDate(currentDate.getDate() + 1);
        continue;
      }

      // --- CRIAÇÃO DO TURNO ---
      const isNightShift = Math.random() > 0.5;
      const startHour = isNightShift ? 18 : 7;

      const shiftStart = new Date(currentDate);
      shiftStart.setHours(startHour, 0, 0);

      const shiftEnd = new Date(shiftStart);
      shiftEnd.setHours(shiftStart.getHours() + DAILY_HOURS);

      // Quilometragem do dia (entre 120km e 180km)
      const kmRodadosHoje = Math.floor(Math.random() * (180 - 120 + 1) + 120);
      const startKmDia = currentKm;
      const endKmDia = currentKm + kmRodadosHoje;

      // Inserir Turno
      const shiftResult = await db.runAsync(`
        INSERT INTO shifts (start_time, end_time, start_km, end_km) 
        VALUES (?, ?, ?, ?)
      `, [shiftStart.toISOString(), shiftEnd.toISOString(), startKmDia, endKmDia]);

      const shiftId = shiftResult.lastInsertRowId;

      // --- CRIAÇÃO DAS CORRIDAS (RIDES) ---
      // Média de R$ 250 a R$ 350 por dia
      let metaDia = Math.floor(Math.random() * (350 - 250 + 1) + 250);
      let faturado = 0;

      while (faturado < metaDia) {
        const valorCorrida = parseFloat((Math.random() * (40 - 8) + 8).toFixed(2)); // Corridas entre 8 e 40 reais
        const app = Math.random() > 0.4 ? 'Uber' : '99'; // 60% Uber, 40% 99

        // Espalha as corridas dentro do horário do turno
        const rideTime = new Date(shiftStart.getTime() + Math.random() * (shiftEnd.getTime() - shiftStart.getTime()));

        await db.runAsync(`
          INSERT INTO rides (shift_id, platform, amount, timestamp) VALUES (?, ?, ?, ?)
        `, [shiftId, app, valorCorrida, rideTime.toISOString()]);

        faturado += valorCorrida;
      }

      // --- ABASTECIMENTO (FUEL LOGS) ---
      // Consumo do dia
      const litrosConsumidos = kmRodadosHoje / KM_PER_LITER;
      currentFuel -= litrosConsumidos;

      // Se tanque < 20%, abastece
      if (currentFuel < (CAR_TANK_CAPACITY * 0.2)) {
        const encherTanque = Math.random() > 0.2; // 80% chance de encher
        let litrosAbastecer = 0;

        if (encherTanque) {
          litrosAbastecer = CAR_TANK_CAPACITY - currentFuel;
          currentFuel = CAR_TANK_CAPACITY;
        } else {
          litrosAbastecer = 20; // Coloca vintão (mentira, 20 litros)
          currentFuel += 20;
        }

        const custoAbastecimento = litrosAbastecer * GAS_PRICE_AVG;

        await db.runAsync(`
          INSERT INTO fuel_logs (date, current_km, liters, total_paid, price_per_liter, is_full_tank)
          VALUES (?, ?, ?, ?, ?, ?)
        `, [
          shiftEnd.toISOString(), // Abastece no fim do turno
          endKmDia,
          parseFloat(litrosAbastecer.toFixed(2)),
          parseFloat(custoAbastecimento.toFixed(2)),
          GAS_PRICE_AVG,
          encherTanque ? 1 : 0
        ]);
      }

      // --- DESPESAS MENSAIS/SEMANAIS ---
      // Lavagem: Plano Mensal (Simulado no dia 05 de cada mês)
      if (currentDate.getDate() === 5) {
        await db.runAsync(`
          INSERT INTO expenses (category, description, amount, date, is_personal)
          VALUES (?, ?, ?, ?, ?)
        `, ['Manutenção', 'Plano Mensal Lavagem (R$20/lavagem est.)', 150.00, currentDate.toISOString(), 0]);
      }

      // Lanche esporádico (1x por semana)
      if (dayOfWeek === 5) { // Sexta-feira
        await db.runAsync(`
          INSERT INTO expenses (category, description, amount, date, is_personal)
          VALUES (?, ?, ?, ?, ?)
        `, ['Alimentação', 'Lanche na rua', 35.00, currentDate.toISOString(), 1]);
      }

      // Atualiza KM geral e Data
      currentKm = endKmDia;
      currentDate.setDate(currentDate.getDate() + 1);
    }

    await db.execAsync('COMMIT;');
    logger.info({ context: 'Database.seed', message: `Seed finalizado com sucesso. KM final: ${currentKm}.` });

  } catch (error) {
    await db.execAsync('ROLLBACK;');
    logger.error({ context: 'Database.seed', message: 'Erro ao executar seed.', error });
  }
}