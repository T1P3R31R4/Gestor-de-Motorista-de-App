// database/mockSeedGenerator.ts
// Gera a massa de dados realista de 3 veículos e 6 meses de histórico para simulação e backup.

export interface DatabaseBackup {
  exportedAt: string;
  version: number;
  tables: Record<string, unknown[]>;
}

export function generateMockBackup(referenceDateStr = '2026-10-28T20:00:00.000Z'): DatabaseBackup {
  const refDate = new Date(referenceDateStr);

  const db_version = [{ id: 1, version: 6 }];

  const settings = [
    { key: 'active_vehicle_id', value: '2' }, // Carro de trabalho ativo por padrão
    { key: 'meta_mensal', value: '5500' },
    { key: 'driver_name', value: 'Carlos Silva (PRO)' },
    { key: 'onboarding_completed', value: '1' },
    { key: 'custo_previsto', value: '0.32' },
    { key: 'consumo_estimado', value: '12.2' },
    { key: 'recommendation_min_turns_window', value: '3' },
    { key: 'mei_enabled', value: '1' },
    { key: 'mei_tax_rate', value: '0.06' },
    { key: 'backup_last_exported_at', value: new Date(refDate.getTime() - 2 * 86400000).toISOString() },
  ];

  const fixed_costs = [
    { id: 1, name: 'IPVA', annual_amount: 2400, enabled: 1 },
    { id: 2, name: 'Seguro', annual_amount: 3200, enabled: 1 },
    { id: 3, name: 'Financiamento', annual_amount: 0, enabled: 0 },
  ];

  const vehicles = [
    {
      id: 1,
      vehicle_type: 'carros',
      car_function: 'passeio',
      car_fuel: 'Elétrico',
      car_model: 'BYD Dolphin Plus Elétrico',
      car_plate: 'ELT-1E24',
      car_year: '2024',
      km_atual: 15850,
      consumo_estimado: 14.5, // kWh/100km
      work_platforms: null,
      created_at: '2026-05-01T08:00:00.000Z',
    },
    {
      id: 2,
      vehicle_type: 'carros',
      car_function: 'trabalho',
      car_fuel: 'Gasolina',
      car_model: 'Chevrolet Onix Plus 1.0 Turbo',
      car_plate: 'UBR-4A20',
      car_year: '2023',
      km_atual: 69200,
      consumo_estimado: 12.2, // km/L
      work_platforms: JSON.stringify(['Uber', '99', 'Shopee (SPX)']),
      created_at: '2026-05-01T08:00:00.000Z',
    },
    {
      id: 3,
      vehicle_type: 'motos',
      car_function: 'passeio',
      car_fuel: 'Gasolina',
      car_model: 'Honda CB 500F',
      car_plate: 'MOT-7E88',
      car_year: '2022',
      km_atual: 12800,
      consumo_estimado: 24.5, // km/L
      work_platforms: null,
      created_at: '2026-05-01T08:00:00.000Z',
    },
  ];

  const maintenance_reminders = [
    // Veículo 1 - Elétrico de Passeio (Plano Adaptativo Elétrico)
    { id: 1, title: 'Rodízio de Pneus', last_km: 10000, interval_km: 10000, notes: 'Feito na concessionária BYD', veiculo_id: 1, item_code: 'tires', last_date: '2026-07-15', interval_days: 180 },
    { id: 2, title: 'Filtro de Cabine', last_km: 10000, interval_km: 15000, notes: 'Troca de filtro de pólen e carvão ativado', veiculo_id: 1, item_code: 'cabin_filter', last_date: '2026-07-15', interval_days: 365 },
    { id: 3, title: 'Fluido de Freio', last_km: 0, interval_km: 40000, notes: 'Original de fábrica testado ok', veiculo_id: 1, item_code: 'brake_fluid', last_date: '2026-05-01', interval_days: 730 },
    { id: 4, title: 'Pastilhas e Discos', last_km: 0, interval_km: 40000, notes: 'Frenagem regenerativa preserva muito as pastilhas', veiculo_id: 1, item_code: 'brakes', last_date: '2026-05-01', interval_days: 365 },
    { id: 5, title: 'Refrigeração da Bateria', last_km: 0, interval_km: 40000, notes: 'Líquido de arrefecimento do pack de baterias', veiculo_id: 1, item_code: 'battery_coolant', last_date: '2026-05-01', interval_days: 730 },

    // Veículo 2 - Carro de Trabalho (Combustão Intensa)
    { id: 6, title: 'Troca de Óleo e Filtro', last_km: 68000, interval_km: 10000, notes: 'Óleo Sintético 5W30 Dexos 1 Gen 3 + Filtro Fram', veiculo_id: 2, item_code: 'oil', last_date: '2026-10-18', interval_days: 180 },
    { id: 7, title: 'Rodízio de Pneus', last_km: 60000, interval_km: 10000, notes: 'Alinhamento e balanceamento 3D incluídos', veiculo_id: 2, item_code: 'tires', last_date: '2026-09-02', interval_days: 180 },
    { id: 8, title: 'Correia Dentada', last_km: 50000, interval_km: 50000, notes: 'Correia banhada a óleo trocada preventiva', veiculo_id: 2, item_code: 'belt', last_date: '2026-07-05', interval_days: 0 },
    { id: 9, title: 'Filtro de Ar', last_km: 60000, interval_km: 15000, notes: 'Troca do elemento filtrante', veiculo_id: 2, item_code: 'air_filter', last_date: '2026-09-02', interval_days: 365 },
    { id: 10, title: 'Filtro de Cabine', last_km: 60000, interval_km: 15000, notes: 'Higienização de ar condicionado feita', veiculo_id: 2, item_code: 'cabin_filter', last_date: '2026-09-02', interval_days: 365 },
    { id: 11, title: 'Fluido de Freio', last_km: 40000, interval_km: 40000, notes: 'DOT 4 Plus sangrado', veiculo_id: 2, item_code: 'brake_fluid', last_date: '2026-05-10', interval_days: 730 },

    // Veículo 3 - Motocicleta de Passeio (Plano Moto)
    { id: 12, title: 'Óleo do Motor', last_km: 12000, interval_km: 3000, notes: 'Motul 5100 10W30 + anel vedação', veiculo_id: 3, item_code: 'oil', last_date: '2026-09-10', interval_days: 180 },
    { id: 13, title: 'Pneus', last_km: 8000, interval_km: 8000, notes: 'Pressão 36/42 psi semanal', veiculo_id: 3, item_code: 'tires', last_date: '2026-05-20', interval_days: 365 },
    { id: 14, title: 'Kit Relação/Transmissão', last_km: 0, interval_km: 15000, notes: 'Corrente lubrificada a cada 500 km', veiculo_id: 3, item_code: 'transmission_kit', last_date: '2026-05-01', interval_days: 365 },
    { id: 15, title: 'Velas de Ignição', last_km: 10000, interval_km: 10000, notes: 'Velas Iridium NGK', veiculo_id: 3, item_code: 'spark', last_date: '2026-07-22', interval_days: 365 },
  ];

  const shifts: Array<Record<string, unknown>> = [];
  const rides: Array<Record<string, unknown>> = [];
  const fuel_logs: Array<Record<string, unknown>> = [];
  const expenses: Array<Record<string, unknown>> = [];

  let shiftIdSeq = 1;
  let rideIdSeq = 1;
  let fuelIdSeq = 1;
  let expenseIdSeq = 1;

  // =========================================================================
  // SIMULAÇÃO: 6 MESES (Maio 2026 a Outubro 2026)
  // =========================================================================
  const startDate = new Date('2026-05-01T00:00:00.000Z');
  const endDate = refDate;
  const totalDays = Math.floor((endDate.getTime() - startDate.getTime()) / 86400000);

  // Quilometragem progressiva do Carro de Trabalho (ID 2): vai de ~39.200 a ~69.200
  let currentKmCarroTrabalho = 39200;

  // Abastecimentos acumulados do Carro de Trabalho
  let kmUltimoAbastecimentoTrabalho = currentKmCarroTrabalho;

  for (let dayOffset = 0; dayOffset <= totalDays; dayOffset++) {
    const curDate = new Date(startDate.getTime() + dayOffset * 86400000);
    const dayOfWeek = curDate.getDay(); // 0 = Domingo, 1 = Segunda, ... 6 = Sábado
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6 || dayOfWeek === 5;
    const dateYMD = curDate.toISOString().slice(0, 10);

    // =======================================================================
    // 1. CARRO DE TRABALHO (ID 2): TURNOS DE TRABALHO
    // Trabalha 5 a 6 dias na semana (descansa geralmente às terças ou segundas)
    // =======================================================================
    const folga = dayOfWeek === 2 && dayOffset % 2 === 0;

    if (!folga) {
      // Alternância estratégica Dia x Noite:
      // Finais de semana e quintas/sextas: forte turno da noite (alta lucratividade)
      // Meio de semana: turnos diurnos ou noturnos
      const isNightShift = isWeekend || dayOffset % 3 === 0;

      let startH: number;
      let durationH: number;
      let kmRodados: number;
      let faturamentoAlvo: number;

      if (isNightShift) {
        // TURNO DA NOITE (ex: 18:30 às 02:30 -> 8 horas)
        // Alta demanda dinâmica, menor trânsito, maior lucro/h
        startH = 18 + (dayOffset % 2); // 18h ou 19h
        durationH = 7.5 + ((dayOffset % 3) * 0.5); // 7.5h a 8.5h
        kmRodados = Math.round(170 + ((dayOffset * 7) % 45)); // 170 a 215 km
        // Média de R$ 52 a R$ 64 por hora!
        faturamentoAlvo = Math.round(durationH * (52 + ((dayOffset * 3) % 14)));
      } else {
        // TURNO DO DIA (ex: 07:00 às 15:30 -> 8.5 horas)
        // Mais trânsito, menor dinâmica, lucro/h moderado
        startH = 7 + (dayOffset % 2); // 07h ou 08h
        durationH = 7.5 + ((dayOffset % 2) * 0.5); // 7.5h ou 8h
        kmRodados = Math.round(145 + ((dayOffset * 5) % 35)); // 145 a 180 km
        // Média de R$ 34 a R$ 39 por hora
        faturamentoAlvo = Math.round(durationH * (34 + ((dayOffset * 2) % 6)));
      }

      const startKm = currentKmCarroTrabalho;
      const endKm = startKm + kmRodados;
      currentKmCarroTrabalho = endKm;

      const shiftStart = new Date(curDate);
      shiftStart.setUTCHours(startH, 15, 0, 0);
      const shiftEnd = new Date(shiftStart.getTime() + durationH * 3600000);

      const shiftId = shiftIdSeq++;
      shifts.push({
        id: shiftId,
        start_time: shiftStart.toISOString(),
        end_time: shiftEnd.toISOString(),
        start_km: startKm,
        end_km: endKm,
        total_breaks: 1,
        veiculo_id: 2,
      });

      // Gerar corridas (Rides) divididas em Uber, 99 e Shopee SPX
      const numRides = Math.round(durationH * 2.2); // ~16 a 20 viagens
      let valorRestante = faturamentoAlvo;

      for (let r = 1; r <= numRides; r++) {
        const isLast = r === numRides;
        let amount: number;

        if (isLast) {
          amount = Math.max(12, valorRestante);
        } else {
          const media = valorRestante / (numRides - r + 1);
          amount = Math.round(media * (0.7 + ((r * 11) % 7) * 0.1) * 100) / 100;
          amount = Math.max(9.5, amount);
          valorRestante -= amount;
        }

        // Distribuição de plataformas:
        // Noite: 65% Uber, 30% 99, 5% Shopee SPX
        // Dia: 45% Uber, 35% 99, 20% Shopee (SPX pacotes comerciais)
        let platform = 'Uber';
        const randPlat = (r + dayOffset) % 10;
        if (isNightShift) {
          if (randPlat < 6) platform = 'Uber';
          else if (randPlat < 9) platform = '99';
          else platform = 'Shopee (SPX)';
        } else {
          if (randPlat < 5) platform = 'Uber';
          else if (randPlat < 8) platform = '99';
          else platform = 'Shopee (SPX)';
        }

        const rideTime = new Date(shiftStart.getTime() + (r / numRides) * durationH * 3600000);

        rides.push({
          id: rideIdSeq++,
          shift_id: shiftId,
          platform,
          amount,
          ride_count: 1,
          timestamp: rideTime.toISOString(),
        });
      }

      // Abastecimento do carro de trabalho a cada ~450 km rodados
      if (currentKmCarroTrabalho - kmUltimoAbastecimentoTrabalho >= 420) {
        kmUltimoAbastecimentoTrabalho = currentKmCarroTrabalho;
        const liters = Math.round((36 + ((dayOffset * 3) % 8)) * 10) / 10; // 36 a 44 L
        const pricePerLiter = Math.round((5.89 + ((dayOffset % 5) * 0.06)) * 100) / 100; // ~R$ 5.89 a 6.13
        const totalPaid = Math.round(liters * pricePerLiter * 100) / 100;

        fuel_logs.push({
          id: fuelIdSeq++,
          date: shiftEnd.toISOString(),
          current_km: currentKmCarroTrabalho,
          liters,
          total_paid: totalPaid,
          price_per_liter: pricePerLiter,
          fuel_type: 'Gasolina',
          is_full_tank: 1,
          veiculo_id: 2,
        });
      }
    }

    // Despesas periódicas do Carro de Trabalho (veiculo_id: 2, is_personal: 0)
    // Lavagem semanal aos sábados
    if (dayOfWeek === 6) {
      expenses.push({
        id: expenseIdSeq++,
        category: 'Limpeza / Estética',
        description: 'Lavagem completa profissional e aspiração',
        amount: 55.0,
        date: `${dateYMD}T16:00:00.000Z`,
        is_personal: 0,
        veiculo_id: 2,
      });
    }

    // Pedágio em corridas intermunicipais (a cada ~15 dias)
    if (dayOffset % 14 === 3) {
      expenses.push({
        id: expenseIdSeq++,
        category: 'Pedágio',
        description: 'Pedágio Viagem Rodovia dos Imigrantes / Bandeirantes',
        amount: 14.8,
        date: `${dateYMD}T21:30:00.000Z`,
        is_personal: 0,
        veiculo_id: 2,
      });
    }

    // =======================================================================
    // 2. CARRO ELÉTRICO DE PASSEIO (ID 1)
    // Despesas de energia / recarga e gastos pessoais
    // =======================================================================
    // Recarga Wallbox residencial a cada 8 dias
    if (dayOffset % 8 === 2) {
      const valorRecarga = Math.round((45 + ((dayOffset * 7) % 25)) * 100) / 100;
      expenses.push({
        id: expenseIdSeq++,
        category: 'Recarga Elétrica',
        description: 'Recarga residencial Wallbox (Bateria 30% a 100%)',
        amount: valorRecarga,
        date: `${dateYMD}T22:00:00.000Z`,
        is_personal: 1,
        veiculo_id: 1,
      });
    }

    // Eletroposto Rápido DC de viagem (1 vez ao mês)
    if (dayOffset % 28 === 10) {
      expenses.push({
        id: expenseIdSeq++,
        category: 'Recarga Elétrica',
        description: 'Recarga rápida eletroposto Shell Recharge / Raízen 50kW',
        amount: 88.5,
        date: `${dateYMD}T15:20:00.000Z`,
        is_personal: 1,
        veiculo_id: 1,
      });
    }

    // Despesas pessoais variadas do usuário (mercado, almoço, família) vinculadas ao passeio
    if (dayOffset % 12 === 4) {
      expenses.push({
        id: expenseIdSeq++,
        category: 'Despesa Pessoal',
        description: 'Supermercado e compras do mês',
        amount: Math.round((280 + ((dayOffset * 17) % 200)) * 100) / 100,
        date: `${dateYMD}T19:00:00.000Z`,
        is_personal: 1,
        veiculo_id: 1,
      });
    }

    // =======================================================================
    // 3. MOTOCICLETA DE PASSEIO (ID 3)
    // Abastecimentos espaçados e manutenção de duas rodas
    // =======================================================================
    // Abastecimento mensal de passeio (1 vez a cada 25 dias)
    if (dayOffset % 26 === 7) {
      const litrosMoto = 12.8;
      const precoLitroMoto = 6.05;
      fuel_logs.push({
        id: fuelIdSeq++,
        date: `${dateYMD}T11:00:00.000Z`,
        current_km: 11000 + Math.round(dayOffset * 9),
        liters: litrosMoto,
        total_paid: Math.round(litrosMoto * precoLitroMoto * 100) / 100,
        price_per_liter: precoLitroMoto,
        fuel_type: 'Gasolina',
        is_full_tank: 1,
        veiculo_id: 3,
      });
    }

    // Lubrificação da corrente e lavagem da moto
    if (dayOffset % 45 === 15) {
      expenses.push({
        id: expenseIdSeq++,
        category: 'Manutenção',
        description: 'Spray lubrificante de corrente C4 Motul + Lavagem da moto',
        amount: 75.0,
        date: `${dateYMD}T10:30:00.000Z`,
        is_personal: 1,
        veiculo_id: 3,
      });
    }
  }

  // Despesas marcantes de manutenção programada do Carro de Trabalho (veiculo_id: 2)
  // Troca de óleo a cada 10.000 km
  expenses.push(
    {
      id: expenseIdSeq++,
      category: 'Manutenção',
      description: 'Troca de Óleo 5W30 Sintético e Filtro de Óleo (48.000 km)',
      amount: 260.0,
      date: '2026-06-20T10:00:00.000Z',
      is_personal: 0,
      veiculo_id: 2,
    },
    {
      id: expenseIdSeq++,
      category: 'Manutenção',
      description: 'Troca de Correia Dentada e Tensores (50.000 km)',
      amount: 650.0,
      date: '2026-07-05T14:30:00.000Z',
      is_personal: 0,
      veiculo_id: 2,
    },
    {
      id: expenseIdSeq++,
      category: 'Manutenção',
      description: 'Pastilhas de freio dianteiras Bosch + Disco (58.000 km)',
      amount: 320.0,
      date: '2026-08-25T11:00:00.000Z',
      is_personal: 0,
      veiculo_id: 2,
    },
    {
      id: expenseIdSeq++,
      category: 'Manutenção',
      description: 'Troca de Óleo, Filtro de Ar e Filtro de Cabine (68.000 km)',
      amount: 310.0,
      date: '2026-10-18T09:30:00.000Z',
      is_personal: 0,
      veiculo_id: 2,
    }
  );

  return {
    exportedAt: refDate.toISOString(),
    version: 6,
    tables: {
      db_version,
      settings,
      vehicles,
      shifts,
      rides,
      fuel_logs,
      expenses,
      maintenance_reminders,
      fixed_costs,
    },
  };
}
