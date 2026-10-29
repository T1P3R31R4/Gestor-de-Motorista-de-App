const fs = require('fs');
const path = require('path');

// Compilação simples do mockSeedGenerator ou execução direta
function generateBackup() {
  // Chamamos a lógica diretamente em JS puro para execução rápida e independente
  const refDate = new Date('2026-10-28T20:00:00.000Z');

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
      consumo_estimado: 14.5,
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
      consumo_estimado: 12.2,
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
      consumo_estimado: 24.5,
      work_platforms: null,
      created_at: '2026-05-01T08:00:00.000Z',
    },
  ];

  const maintenance_reminders = [
    // Veículo 1 - Elétrico de Passeio
    { id: 1, title: 'Rodízio de Pneus', last_km: 10000, interval_km: 10000, notes: 'Feito na concessionária BYD', veiculo_id: 1, item_code: 'tires', last_date: '2026-07-15', interval_days: 180 },
    { id: 2, title: 'Filtro de Cabine', last_km: 10000, interval_km: 15000, notes: 'Troca de filtro de pólen e carvão ativado', veiculo_id: 1, item_code: 'cabin_filter', last_date: '2026-07-15', interval_days: 365 },
    { id: 3, title: 'Fluido de Freio', last_km: 0, interval_km: 40000, notes: 'Original de fábrica testado ok', veiculo_id: 1, item_code: 'brake_fluid', last_date: '2026-05-01', interval_days: 730 },
    { id: 4, title: 'Pastilhas e Discos', last_km: 0, interval_km: 40000, notes: 'Frenagem regenerativa preserva muito as pastilhas', veiculo_id: 1, item_code: 'brakes', last_date: '2026-05-01', interval_days: 365 },
    { id: 5, title: 'Refrigeração da Bateria', last_km: 0, interval_km: 40000, notes: 'Líquido de arrefecimento do pack de baterias', veiculo_id: 1, item_code: 'battery_coolant', last_date: '2026-05-01', interval_days: 730 },

    // Veículo 2 - Carro de Trabalho
    { id: 6, title: 'Troca de Óleo e Filtro', last_km: 68000, interval_km: 10000, notes: 'Óleo Sintético 5W30 Dexos 1 Gen 3 + Filtro Fram', veiculo_id: 2, item_code: 'oil', last_date: '2026-10-18', interval_days: 180 },
    { id: 7, title: 'Rodízio de Pneus', last_km: 60000, interval_km: 10000, notes: 'Alinhamento e balanceamento 3D incluídos', veiculo_id: 2, item_code: 'tires', last_date: '2026-09-02', interval_days: 180 },
    { id: 8, title: 'Correia Dentada', last_km: 50000, interval_km: 50000, notes: 'Correia banhada a óleo trocada preventiva', veiculo_id: 2, item_code: 'belt', last_date: '2026-07-05', interval_days: 0 },
    { id: 9, title: 'Filtro de Ar', last_km: 60000, interval_km: 15000, notes: 'Troca do elemento filtrante', veiculo_id: 2, item_code: 'air_filter', last_date: '2026-09-02', interval_days: 365 },
    { id: 10, title: 'Filtro de Cabine', last_km: 60000, interval_km: 15000, notes: 'Higienização de ar condicionado feita', veiculo_id: 2, item_code: 'cabin_filter', last_date: '2026-09-02', interval_days: 365 },
    { id: 11, title: 'Fluido de Freio', last_km: 40000, interval_km: 40000, notes: 'DOT 4 Plus sangrado', veiculo_id: 2, item_code: 'brake_fluid', last_date: '2026-05-10', interval_days: 730 },

    // Veículo 3 - Motocicleta de Passeio
    { id: 12, title: 'Óleo do Motor', last_km: 12000, interval_km: 3000, notes: 'Motul 5100 10W30 + anel vedação', veiculo_id: 3, item_code: 'oil', last_date: '2026-09-10', interval_days: 180 },
    { id: 13, title: 'Pneus', last_km: 8000, interval_km: 8000, notes: 'Pressão 36/42 psi semanal', veiculo_id: 3, item_code: 'tires', last_date: '2026-05-20', interval_days: 365 },
    { id: 14, title: 'Kit Relação/Transmissão', last_km: 0, interval_km: 15000, notes: 'Corrente lubrificada a cada 500 km', veiculo_id: 3, item_code: 'transmission_kit', last_date: '2026-05-01', interval_days: 365 },
    { id: 15, title: 'Velas de Ignição', last_km: 10000, interval_km: 10000, notes: 'Velas Iridium NGK', veiculo_id: 3, item_code: 'spark', last_date: '2026-07-22', interval_days: 365 },
  ];

  const shifts = [];
  const rides = [];
  const fuel_logs = [];
  const expenses = [];

  let shiftIdSeq = 1;
  let rideIdSeq = 1;
  let fuelIdSeq = 1;
  let expenseIdSeq = 1;

  const startDate = new Date('2026-05-01T00:00:00.000Z');
  const totalDays = Math.floor((refDate.getTime() - startDate.getTime()) / 86400000);

  let currentKmCarroTrabalho = 39200;
  let kmUltimoAbastecimentoTrabalho = currentKmCarroTrabalho;

  for (let dayOffset = 0; dayOffset <= totalDays; dayOffset++) {
    const curDate = new Date(startDate.getTime() + dayOffset * 86400000);
    const dayOfWeek = curDate.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6 || dayOfWeek === 5;
    const dateYMD = curDate.toISOString().slice(0, 10);

    // Carro de trabalho: folga ocasional às terças-feiras
    const folga = dayOfWeek === 2 && dayOffset % 2 === 0;

    if (!folga) {
      // Diferenciação nítida: Turnos de Noite rendem significativamente mais por hora
      const isNightShift = isWeekend || dayOffset % 3 === 0;

      let startH;
      let durationH;
      let kmRodados;
      let faturamentoAlvo;

      if (isNightShift) {
        // NOITE: Início 18h ou 19h | Lucro/h alto | R$ 52 a R$ 64 / hora
        startH = 18 + (dayOffset % 2);
        durationH = 7.5 + ((dayOffset % 3) * 0.5);
        kmRodados = Math.round(170 + ((dayOffset * 7) % 45));
        faturamentoAlvo = Math.round(durationH * (54 + ((dayOffset * 3) % 12)));
      } else {
        // DIA: Início 07h ou 08h | Lucro/h moderado | R$ 34 a R$ 39 / hora
        startH = 7 + (dayOffset % 2);
        durationH = 7.5 + ((dayOffset % 2) * 0.5);
        kmRodados = Math.round(145 + ((dayOffset * 5) % 35));
        faturamentoAlvo = Math.round(durationH * (35 + ((dayOffset * 2) % 5)));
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

      const numRides = Math.round(durationH * 2.2);
      let valorRestante = faturamentoAlvo;

      for (let r = 1; r <= numRides; r++) {
        const isLast = r === numRides;
        let amount;

        if (isLast) {
          amount = Math.max(12, valorRestante);
        } else {
          const media = valorRestante / (numRides - r + 1);
          amount = Math.round(media * (0.75 + ((r * 11) % 6) * 0.1) * 100) / 100;
          amount = Math.max(9.5, amount);
          valorRestante -= amount;
        }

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

      // Abastecimento do carro de trabalho a cada ~450 km
      if (currentKmCarroTrabalho - kmUltimoAbastecimentoTrabalho >= 420) {
        kmUltimoAbastecimentoTrabalho = currentKmCarroTrabalho;
        const liters = Math.round((36 + ((dayOffset * 3) % 8)) * 10) / 10;
        const pricePerLiter = Math.round((5.89 + ((dayOffset % 5) * 0.06)) * 100) / 100;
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

    // Despesas do Carro de Trabalho (veiculo_id: 2, is_personal: 0)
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

    // Carro Elétrico de Passeio (veiculo_id: 1, is_personal: 1)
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

    if (dayOffset % 12 === 4) {
      expenses.push({
        id: expenseIdSeq++,
        category: 'Despesa Pessoal',
        description: 'Supermercado e compras da família',
        amount: Math.round((280 + ((dayOffset * 17) % 200)) * 100) / 100,
        date: `${dateYMD}T19:00:00.000Z`,
        is_personal: 1,
        veiculo_id: 1,
      });
    }

    // Motocicleta de Passeio (veiculo_id: 3, is_personal: 1)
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

  // Despesas adicionais de manutenção do carro de trabalho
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

const mock = generateBackup();
const jsonContent = JSON.stringify(mock, null, 2);

// Salva em assets/mock-backup-3veiculos-6meses.json
const assetsPath = path.join(__dirname, '..', 'assets', 'mock-backup-3veiculos-6meses.json');
fs.writeFileSync(assetsPath, jsonContent, 'utf8');
console.log('Arquivo salvo com sucesso em:', assetsPath);

// Salva também na raiz do projeto para conveniência
const rootPath = path.join(__dirname, '..', 'mock-backup-3veiculos-6meses.json');
fs.writeFileSync(rootPath, jsonContent, 'utf8');
console.log('Arquivo salvo com sucesso em:', rootPath);

console.log('Resumo do Mock Gerado:');
console.log('- Veículos:', mock.tables.vehicles.length);
console.log('- Turnos:', mock.tables.shifts.length);
console.log('- Corridas:', mock.tables.rides.length);
console.log('- Abastecimentos:', mock.tables.fuel_logs.length);
console.log('- Despesas:', mock.tables.expenses.length);
console.log('- Lembretes de Manutenção:', mock.tables.maintenance_reminders.length);
