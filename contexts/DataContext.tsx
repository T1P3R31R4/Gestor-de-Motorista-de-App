import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { createContext, ReactNode, useCallback, useContext, useState } from 'react';

interface DadosVeiculo {
  faturamento: number;       // Tudo que entrou
  lucroOperacional: number;  // Faturamento - Custos do Carro (O Lucro da Empresa)
  gastosCarro: number;       // Combustível + Manutenção
  gastosPessoais: number;    // Lanche, retiradas (Não afeta o lucro da empresa, afeta o caixa)
  saldoCaixa: number;        // Dinheiro real na mão (Lucro - Pessoal)
  kmAtual: number;
  consumoMedio: number;
  consumoEstimado: number;
  precoGasolinaMedio: number;
  horasTrabalhadasMes: string;
  metaMensal: number;
}

interface DataContextProps {
  dados: DadosVeiculo;
  turnoAbertoId: number | null;
  atualizarDados: () => Promise<void>;
  salvarConfiguracoes: (meta: number, consumo: number) => Promise<void>;
  getCustoPorKm: () => string;
  resetarBancoDeDados: () => Promise<void>;
}

export const DataContext = createContext<DataContextProps>({} as DataContextProps);

export function DataProvider({ children }: { children: ReactNode }) {
  const [dados, setDados] = useState<DadosVeiculo>({
    faturamento: 0,
    lucroOperacional: 0,
    gastosCarro: 0,
    gastosPessoais: 0,
    saldoCaixa: 0,
    kmAtual: 0,
    consumoMedio: 0,
    consumoEstimado: 10.0,
    precoGasolinaMedio: 0,
    horasTrabalhadasMes: "0h 00m",
    metaMensal: 3000,
  });

  const [turnoAbertoId, setTurnoAbertoId] = useState<number | null>(null);

  const getCustoPorKm = () => {
    const consumoEfetivo = dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado;
    if (consumoEfetivo === 0 || dados.precoGasolinaMedio === 0) return "0.00";
    return (dados.precoGasolinaMedio / consumoEfetivo).toFixed(2);
  };

  const salvarConfiguracoes = async (meta: number, consumo: number) => {
    try {
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['meta_mensal', meta.toString()]);
      await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['consumo_estimado', consumo.toString()]);
      await atualizarDados();
    } catch (error) {
      console.error("Erro ao salvar config:", error);
    }
  };

  const resetarBancoDeDados = async () => {
    try {
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      await db.execAsync(`
        DELETE FROM rides; DELETE FROM shifts; DELETE FROM fuel_logs; DELETE FROM expenses;
      `);
      await atualizarDados();
    } catch (error) {
      console.error("Erro ao resetar:", error);
    }
  };

  const atualizarDados = async () => {
    try {
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

      // 1. Configurações e Turno
      const settingsResult = await db.getAllAsync<{ key: string, value: string }>('SELECT key, value FROM settings');
      const settingsMap = settingsResult.reduce((acc, curr) => ({ ...acc, [curr.key]: curr.value }), {} as any);

      const turnoResult = await db.getAllAsync<{ id: number }>('SELECT id FROM shifts WHERE end_time IS NULL ORDER BY id DESC LIMIT 1');
      setTurnoAbertoId(turnoResult.length > 0 ? turnoResult[0].id : null);

      const kmResult = await db.getAllAsync<{ max_km: number }>('SELECT MAX(MAX(start_km), MAX(COALESCE(end_km, 0))) as max_km FROM shifts');
      const combResult = await db.getAllAsync<{ preco: number }>('SELECT price_per_liter as preco FROM fuel_logs ORDER BY id DESC LIMIT 1');

      // 2. FINANÇAS DO MÊS 💰

      // A. Receita
      const caixaResult = await db.getAllAsync<{ total: number }>(`
        SELECT SUM(amount) as total FROM rides 
        WHERE strftime('%Y-%m', timestamp) = strftime('%Y-%m', 'now')
      `);
      const receitaBruta = caixaResult[0]?.total || 0;

      // B. Combustível (Custo Operacional)
      const fuelResult = await db.getAllAsync<{ total: number }>(`
        SELECT SUM(total_paid) as total FROM fuel_logs 
        WHERE strftime('%Y-%m', date) = strftime('%Y-%m', 'now')
      `);
      const custoCombustivel = fuelResult[0]?.total || 0;

      // C. Despesas (Separadas: Carro vs Pessoal)
      // is_personal = 0 ou NULL (Assume empresa se for antigo)
      const despCarroRes = await db.getAllAsync<{ total: number }>(`
        SELECT SUM(amount) as total FROM expenses 
        WHERE strftime('%Y-%m', date) = strftime('%Y-%m', 'now') AND (is_personal = 0 OR is_personal IS NULL)
      `);
      const despesasCarro = despCarroRes[0]?.total || 0;

      const despPessoalRes = await db.getAllAsync<{ total: number }>(`
        SELECT SUM(amount) as total FROM expenses 
        WHERE strftime('%Y-%m', date) = strftime('%Y-%m', 'now') AND is_personal = 1
      `);
      const despesasPessoais = despPessoalRes[0]?.total || 0;

      // D. Cálculos Finais
      const gastosCarroTotal = custoCombustivel + despesasCarro;
      const lucroOperacional = receitaBruta - gastosCarroTotal; // Lucro da Empresa
      const saldoCaixa = lucroOperacional - despesasPessoais;   // Dinheiro no Bolso

      // 3. Consumo Real
      const tanquesCheios = await db.getAllAsync<{ id: number; current_km: number }>(`SELECT id, current_km FROM fuel_logs WHERE is_full_tank = 1 ORDER BY current_km DESC LIMIT 2`);
      let consumoCalculado = 0;
      if (tanquesCheios.length >= 2) {
        const dist = tanquesCheios[0].current_km - tanquesCheios[1].current_km;
        const litrosRes = await db.getAllAsync<{ total: number }>(`SELECT SUM(liters) as total FROM fuel_logs WHERE id > ? AND id <= ?`, [tanquesCheios[1].id, tanquesCheios[0].id]);
        const litros = litrosRes[0]?.total || 0;
        if (litros > 0) consumoCalculado = parseFloat((dist / litros).toFixed(1));
      }

      // 4. Horas
      const horasResult = await db.getAllAsync<{ total: number }>(`SELECT SUM((julianday(end_time) - julianday(start_time)) * 24) as total FROM shifts WHERE strftime('%Y-%m', start_time) = strftime('%Y-%m', 'now') AND end_time IS NOT NULL`);
      const totalH = horasResult[0]?.total || 0;
      const h = Math.floor(totalH);
      const m = Math.round((totalH - h) * 60);

      setDados({
        faturamento: receitaBruta,
        lucroOperacional: lucroOperacional,
        gastosCarro: gastosCarroTotal,
        gastosPessoais: despesasPessoais,
        saldoCaixa: saldoCaixa,
        kmAtual: kmResult[0]?.max_km || 0,
        consumoMedio: consumoCalculado,
        consumoEstimado: parseFloat(settingsMap['consumo_estimado'] || '10.0'),
        precoGasolinaMedio: combResult[0]?.preco || 0,
        horasTrabalhadasMes: `${h}h ${m.toString().padStart(2, '0')}m`,
        metaMensal: parseFloat(settingsMap['meta_mensal'] || '3000')
      });

    } catch (error) {
      console.error("Erro ao atualizar contexto:", error);
    }
  };

  useFocusEffect(
    useCallback(() => {
      atualizarDados();
    }, [])
  );

  return (
    <DataContext.Provider value={{ dados, turnoAbertoId, atualizarDados, salvarConfiguracoes, getCustoPorKm, resetarBancoDeDados }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  return useContext(DataContext);
}