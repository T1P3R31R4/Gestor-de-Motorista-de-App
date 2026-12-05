import {
  getActiveVehicle,
  getDashboardData,
  listVehicles,
  resetFinancialData,
  saveConfigSettings,
  setActiveVehicle,
  VehicleRow,
} from '@/database/services';
import type { OfferCost } from '@/utils/offerSignal';
import { useOfferReader } from '@/hooks/useOfferReader';
import { logger } from '@/utils/logger';
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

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
  energyCostKm: number | null;
  offerOperatingCost: OfferCost | null;
  partialEnergyPrice: boolean;
  horasTrabalhadasMes: string;
  horasTrabalhadasHoje: string;
  horasTrabalhadasHojeDecimal: number;
  mediaReceitaHoraMes: number;
  mediaCustoHoraMes: number;
  mediaLucroHoraMes: number;
  metaMensal: number;
  custoPrevisto: number;
  reservaCustosFixosDia: number;
  meiDasEstimadoMes: number;
  backupLastExportedAt: string;
  comparativoTurnos: {
    melhorTurnoReceitaHora: 'Dia' | 'Noite' | 'Empate';
    melhorTurnoLucroHora: 'Dia' | 'Noite' | 'Empate';
    dia: { turnos: number; horas: number; receitaHora: number; custoHora: number; lucroHora: number };
    noite: { turnos: number; horas: number; receitaHora: number; custoHora: number; lucroHora: number };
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

interface DataContextProps {
  dados: DadosVeiculo;
  turnoAbertoId: number | null;
  veiculoAtivo: VehicleRow | null;
  listaVeiculos: VehicleRow[];
  atualizarDados: () => Promise<void>;
  mudarVeiculoAtivo: (id: number) => Promise<void>;
  salvarConfiguracoes: (
    meta: number,
    consumo: number,
    opts?: { driverName?: string; custoPrevisto?: number; recomendacaoMinTurnosJanela?: number }
  ) => Promise<void>;
  getCustoPorKm: () => string;
  resetarBancoDeDados: () => Promise<void>;
}

const dadosIniciais: DadosVeiculo = {
  faturamento: 0,
  lucroOperacional: 0,
  gastosCarro: 0,
  gastosPessoais: 0,
  saldoCaixa: 0,
  kmAtual: 0,
  consumoMedio: 0,
  consumoEstimado: 10.0,
  precoGasolinaMedio: 0,
  energyCostKm: null,
  offerOperatingCost: null,
  partialEnergyPrice: false,
  horasTrabalhadasMes: '0h 00m',
  horasTrabalhadasHoje: '0h 00m',
  horasTrabalhadasHojeDecimal: 0,
  mediaReceitaHoraMes: 0,
  mediaCustoHoraMes: 0,
  mediaLucroHoraMes: 0,
  metaMensal: 4000,
  custoPrevisto: 0.30,
  reservaCustosFixosDia: 0,
  meiDasEstimadoMes: 0,
  backupLastExportedAt: '',
  comparativoTurnos: {
    melhorTurnoReceitaHora: 'Empate',
    melhorTurnoLucroHora: 'Empate',
    dia: { turnos: 0, horas: 0, receitaHora: 0, custoHora: 0, lucroHora: 0 },
    noite: { turnos: 0, horas: 0, receitaHora: 0, custoHora: 0, lucroHora: 0 },
    insight: 'Sem dados suficientes para comparar turnos ainda.',
  },
  recomendacaoHorario30Dias: {
    janela: 'Sem dados',
    turnos: 0,
    horas: 0,
    receitaHora: 0,
    custoHora: 0,
    lucroHora: 0,
    ganhoVsMedia: 0,
    insight: 'Ainda sem historico suficiente para recomendar horario.',
  },
};

export const DataContext = createContext<DataContextProps>({} as DataContextProps);

export function DataProvider({ children }: { children: ReactNode }) {
  const [dados, setDados] = useState<DadosVeiculo>(dadosIniciais);
  const [turnoAbertoId, setTurnoAbertoId] = useState<number | null>(null);
  const [veiculoAtivo, setVeiculoAtivoState] = useState<VehicleRow | null>(null);
  const [listaVeiculos, setListaVeiculos] = useState<VehicleRow[]>([]);

  useOfferReader(veiculoAtivo?.id ?? null, turnoAbertoId);

  const getCustoPorKm = () => dados.offerOperatingCost?.perKm.toFixed(2).replace('.', ',') ?? 'Indisponível';

  const salvarConfiguracoes = async (
    meta: number,
    consumo: number,
    opts?: { driverName?: string; custoPrevisto?: number; recomendacaoMinTurnosJanela?: number }
  ) => {
    try {
      await saveConfigSettings(meta, consumo, opts);
      await atualizarDados();
    } catch (error) {
      logger.error({ context: 'DataContext.salvarConfiguracoes', message: 'Erro ao salvar configurações.', error });
      throw error;
    }
  };

  const resetarBancoDeDados = async () => {
    try {
      await resetFinancialData();
      await atualizarDados();
    } catch (error) {
      logger.error({ context: 'DataContext.resetarBancoDeDados', message: 'Erro ao resetar dados financeiros.', error });
      throw error;
    }
  };

  const atualizarDados = useCallback(async () => {
    try {
      const [veiculoAtivoResult, lista] = await Promise.all([
        getActiveVehicle(),
        listVehicles(),
      ]);

      const dashboard = await getDashboardData(veiculoAtivoResult?.id);

      setVeiculoAtivoState(veiculoAtivoResult);
      setListaVeiculos(lista);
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
        energyCostKm: dashboard.energyCostKm,
        offerOperatingCost: dashboard.offerOperatingCost,
        partialEnergyPrice: dashboard.partialEnergyPrice,
        horasTrabalhadasMes: dashboard.horasTrabalhadasMes,
        horasTrabalhadasHoje: dashboard.horasTrabalhadasHoje,
        horasTrabalhadasHojeDecimal: dashboard.horasTrabalhadasHojeDecimal,
        mediaReceitaHoraMes: dashboard.mediaReceitaHoraMes,
        mediaCustoHoraMes: dashboard.mediaCustoHoraMes,
        mediaLucroHoraMes: dashboard.mediaLucroHoraMes,
        metaMensal: dashboard.metaMensal,
        custoPrevisto: dashboard.custoPrevisto,
        reservaCustosFixosDia: dashboard.reservaCustosFixosDia,
        meiDasEstimadoMes: dashboard.meiDasEstimadoMes,
        backupLastExportedAt: dashboard.backupLastExportedAt,
        comparativoTurnos: dashboard.comparativoTurnos,
        recomendacaoHorario30Dias: dashboard.recomendacaoHorario30Dias,
      });
    } catch (error) {
      logger.error({ context: 'DataContext.atualizarDados', message: 'Erro ao atualizar contexto principal.', error });
    }
  }, []);

  const mudarVeiculoAtivo = useCallback(async (id: number) => {
    try {
      await setActiveVehicle(id);
      await atualizarDados();
    } catch (error) {
      logger.error({ context: 'DataContext.mudarVeiculoAtivo', message: 'Erro ao mudar veículo ativo.', error });
      throw error;
    }
  }, [atualizarDados]);

  useEffect(() => {
    atualizarDados();
  }, [atualizarDados]);

  return (
    <DataContext.Provider
      value={{
        dados,
        turnoAbertoId,
        veiculoAtivo,
        listaVeiculos,
        atualizarDados,
        mudarVeiculoAtivo,
        salvarConfiguracoes,
        getCustoPorKm,
        resetarBancoDeDados,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  return useContext(DataContext);
}
