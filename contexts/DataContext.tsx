import {
  getDashboardData,
  resetFinancialData,
  saveConfigSettings
} from '@/database/services';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

interface DadosVeiculo {
  faturamento: number;
  lucroOperacional: number;
  gastosCarro: number;
  gastosPessoais: number;
  saldoCaixa: number;
  kmAtual: number;
  consumoMedio: number;
  consumoEstimado: number;
  precoGasolinaMedio: number;
  horasTrabalhadasMes: string;
  metaMensal: number;
  custoPrevisto: number;
}

interface DataContextProps {
  dados: DadosVeiculo;
  turnoAbertoId: number | null;
  atualizarDados: () => Promise<void>;
  salvarConfiguracoes: (
    meta: number,
    consumo: number,
    opts?: { driverName?: string; custoPrevisto?: number }
  ) => Promise<void>;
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
    custoPrevisto: 0.30,
  });

  const [turnoAbertoId, setTurnoAbertoId] = useState<number | null>(null);

  const getCustoPorKm = () => {
    const consumoEfetivo = dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado;
    if (consumoEfetivo === 0) return dados.custoPrevisto.toFixed(2);
    const custoCombustivel = dados.precoGasolinaMedio > 0 ? dados.precoGasolinaMedio / consumoEfetivo : 0;
    return (custoCombustivel + dados.custoPrevisto).toFixed(2);
  };

  const salvarConfiguracoes = async (
    meta: number,
    consumo: number,
    opts?: { driverName?: string; custoPrevisto?: number }
  ) => {
    try {
      await saveConfigSettings(meta, consumo, opts);
      await atualizarDados();
    } catch (error) {
      console.error("Erro ao salvar config:", error);
    }
  };

  const resetarBancoDeDados = async () => {
    try {
      await resetFinancialData();
      await atualizarDados();
    } catch (error) {
      console.error("Erro ao resetar:", error);
    }
  };

  const atualizarDados = async () => {
    try {
      const dashboard = await getDashboardData();

      setTurnoAbertoId(dashboard.turnoAbertoId);
      setDados({
        faturamento: dashboard.faturamento,
        lucroOperacional: dashboard.lucroOperacional,
        gastosCarro: dashboard.gastosCarro,
        gastosPessoais: dashboard.gastosPessoais,
        saldoCaixa: dashboard.saldoCaixa,
        kmAtual: dashboard.kmAtual,
        consumoMedio: dashboard.consumoMedio,
        consumoEstimado: dashboard.consumoEstimado,
        precoGasolinaMedio: dashboard.precoGasolinaMedio,
        horasTrabalhadasMes: dashboard.horasTrabalhadasMes,
        metaMensal: dashboard.metaMensal,
        custoPrevisto: dashboard.custoPrevisto
      });
    } catch (error) {
      console.error("Erro ao atualizar contexto:", error);
    }
  };

  // Carrega os dados quando o DataProvider é montado
  // Isso garante que o banco seja acessado logo após a inicialização
  useEffect(() => {
    atualizarDados();
  }, []);

  return (
    <DataContext.Provider value={{ dados, turnoAbertoId, atualizarDados, salvarConfiguracoes, getCustoPorKm, resetarBancoDeDados }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  return useContext(DataContext);
}