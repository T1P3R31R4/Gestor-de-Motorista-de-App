import DashboardCard from '@/components/DashboardCard';
import MonthSelector from '@/components/MonthSelector';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
    getHeatmapInsightByMonth,
    getLucratividadeData,
    getMesSQL,
    HeatmapInsight,
    MetricaDiaria,
    MetricaMensal,
} from '@/database/services';
import { logger } from '@/utils/logger';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { BarChart, LineChart } from 'react-native-gifted-charts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const CHART_WIDTH = Math.min(Dimensions.get('window').width - 80, 320);

export default function LucratividadeScreen() {
  const insets = useSafeAreaInsets();
  const { veiculoAtivo } = useData();
  const [loading, setLoading] = useState(true);
  const [dataFiltro, setDataFiltro] = useState(new Date());
  const [resumo, setResumo] = useState({
    receita: 0,
    gastosCarro: 0,
    gastosPessoais: 0,
    lucroOperacional: 0,
    saldoCaixa: 0,
  });
  const [metricasPorDia, setMetricasPorDia] = useState<MetricaDiaria[]>([]);
  const [metricasPorMes, setMetricasPorMes] = useState<MetricaMensal[]>([]);
  const [heatmapInsight, setHeatmapInsight] = useState<HeatmapInsight | null>(null);

  const getMesFormatado = (date: Date) => {
    return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  };

  const mudarMes = (direcao: number) => {
    const novaData = new Date(dataFiltro);
    novaData.setMonth(novaData.getMonth() + direcao);
    setDataFiltro(novaData);
  };

  const carregarDados = useCallback(async () => {
    try {
      setLoading(true);
      const mesAlvo = getMesSQL(dataFiltro);
      const dados = await getLucratividadeData(mesAlvo, {
        incluirMesesAnteriores: 6,
        veiculoId: veiculoAtivo?.id,
      });
      const insight = await getHeatmapInsightByMonth(mesAlvo, veiculoAtivo?.id);
      setResumo(dados.resumoMes);
      setMetricasPorDia(dados.metricasPorDia);
      setMetricasPorMes(dados.metricasPorMes);
      setHeatmapInsight(insight);
    } catch (error) {
      logger.error({ context: 'Lucratividade.carregarDados', message: 'Falha ao carregar dados de lucratividade.', error });
    } finally {
      setLoading(false);
    }
  }, [dataFiltro, veiculoAtivo?.id]);

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [carregarDados])
  );

  const dadosLinhaLucro = metricasPorDia.map((m) => ({
    value: m.lucroOperacional,
    label: m.dia.toString(),
    dataPointText: m.lucroOperacional >= 0 ? m.lucroOperacional.toFixed(0) : m.lucroOperacional.toFixed(0),
    dataPointColor: m.lucroOperacional >= 0 ? colors.primary : colors.danger,
  }));

  const dadosLinhaReceita = metricasPorDia.map((m) => ({
    value: m.receita,
    label: m.dia.toString(),
    dataPointText: m.receita > 0 ? m.receita.toFixed(0) : '',
  }));

  const dadosBarrasMensais = metricasPorMes.map((m) => ({
    value: m.lucroOperacional,
    label: m.mesFormatado,
    frontColor: m.lucroOperacional >= 0 ? colors.primary : colors.danger,
    dataPointText: m.lucroOperacional.toFixed(0),
  }));

  const dadosBarrasResumo = [
    { value: resumo.receita, label: 'Receita', frontColor: colors.primary },
    { value: resumo.gastosCarro, label: 'Carro', frontColor: colors.danger },
    { value: resumo.gastosPessoais, label: 'Pessoal', frontColor: colors.personal },
  ].filter((d) => d.value > 0);

  const corLucro = resumo.lucroOperacional >= 0 ? colors.primary : colors.danger;
  const corSaldo = resumo.saldoCaixa >= 0 ? colors.text : colors.danger;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Lucratividade</Text>
        <Text style={styles.subtitle}>Métricas e evolução por período</Text>
        <MonthSelector
          formattedMonth={getMesFormatado(dataFiltro)}
          onPrev={() => mudarMes(-1)}
          onNext={() => mudarMes(1)}
        />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 32 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.resumoGrid}>
            <DashboardCard
              title="Receita do Mês"
              value={resumo.receita.toFixed(2)}
              unit="R$"
              alertColor={colors.primary}
            />
            <DashboardCard
              title="Lucro Operacional"
              value={resumo.lucroOperacional.toFixed(2)}
              unit="R$"
              alertColor={corLucro}
            />
            <DashboardCard
              title="Gastos Carro"
              value={resumo.gastosCarro.toFixed(2)}
              unit="R$"
              alertColor={colors.danger}
            />
            <DashboardCard
              title="Gastos Pessoais"
              value={resumo.gastosPessoais.toFixed(2)}
              unit="R$"
              alertColor={colors.personal}
            />
            <DashboardCard
              title="Saldo Caixa"
              value={resumo.saldoCaixa.toFixed(2)}
              unit="R$"
              alertColor={corSaldo}
            />
          </View>

          <View style={styles.chartContainer}>
            <Text style={styles.chartTitle}>Mapa de Calor Financeiro</Text>
            {heatmapInsight ? (
              <View>
                <Text style={styles.heatText}>{heatmapInsight.insightText}</Text>
                <Text style={styles.heatSub}>Melhor janela: {heatmapInsight.bestWindow} (R$ {heatmapInsight.bestAvgPerHour.toFixed(2)}/h)</Text>
                <Text style={styles.heatSub}>Pior janela: {heatmapInsight.worstWindow} (R$ {heatmapInsight.worstAvgPerHour.toFixed(2)}/h)</Text>
              </View>
            ) : (
              <Text style={styles.emptyText}>Ainda sem dados suficientes para insight por horario.</Text>
            )}
          </View>

          <View style={styles.chartContainer}>
            <Text style={styles.chartTitle}>Evolução do Lucro (por dia)</Text>
            {dadosLinhaLucro.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <LineChart
                  data={dadosLinhaLucro}
                  width={Math.max(CHART_WIDTH, dadosLinhaLucro.length * 24)}
                  color={colors.primary}
                  thickness={2}
                  xAxisLabelTextStyle={{ color: colors.chartMuted, fontSize: 10 }}
                  yAxisTextStyle={{ color: colors.chartMuted, fontSize: 10 }}
                  yAxisThickness={0}
                  xAxisThickness={1}
                  xAxisColor={colors.inputBackground}
                  hideRules
                  initialSpacing={16}
                  endSpacing={16}
                  curved
                  noOfSections={4}
                  maxValue={
                    Math.max(...dadosLinhaLucro.map((d) => d.value), 0) * 1.15 || 100
                  }
                />
              </ScrollView>
            ) : (
              <Text style={styles.emptyText}>Sem dados diários neste mês.</Text>
            )}
          </View>

          <View style={styles.chartContainer}>
            <Text style={styles.chartTitle}>Receita por Dia</Text>
            {dadosLinhaReceita.some((d) => d.value > 0) ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <LineChart
                  data={dadosLinhaReceita}
                  width={Math.max(CHART_WIDTH, dadosLinhaReceita.length * 24)}
                  color={colors.primary}
                  thickness={2}
                  dataPointsColor={colors.primary}
                  xAxisLabelTextStyle={{ color: colors.chartMuted, fontSize: 10 }}
                  yAxisTextStyle={{ color: colors.chartMuted, fontSize: 10 }}
                  yAxisThickness={0}
                  xAxisThickness={1}
                  xAxisColor={colors.inputBackground}
                  hideRules
                  initialSpacing={16}
                  endSpacing={16}
                  curved
                />
              </ScrollView>
            ) : (
              <Text style={styles.emptyText}>Sem receita registrada neste mês.</Text>
            )}
          </View>

          <View style={styles.chartContainer}>
            <Text style={styles.chartTitle}>Receita vs Gastos (mês atual)</Text>
            {dadosBarrasResumo.length > 0 ? (
              <BarChart
                data={dadosBarrasResumo}
                barWidth={36}
                barBorderRadius={4}
                frontColor="lightgray"
                yAxisThickness={0}
                xAxisThickness={0}
                yAxisTextStyle={{ color: colors.chartMuted }}
                xAxisLabelTextStyle={{ color: colors.chartMuted }}
                isAnimated
                noOfSections={4}
                width={CHART_WIDTH}
              />
            ) : (
              <Text style={styles.emptyText}>Sem movimentação neste mês.</Text>
            )}
          </View>

          <View style={styles.chartContainer}>
            <Text style={styles.chartTitle}>Lucro - Últimos 6 Meses</Text>
            {dadosBarrasMensais.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <BarChart
                  data={dadosBarrasMensais}
                  barWidth={28}
                  barBorderRadius={4}
                  yAxisThickness={0}
                  xAxisThickness={0}
                  yAxisTextStyle={{ color: colors.chartMuted, fontSize: 10 }}
                  xAxisLabelTextStyle={{ color: colors.chartMuted, fontSize: 9 }}
                  isAnimated
                  noOfSections={4}
                  width={Math.max(CHART_WIDTH, dadosBarrasMensais.length * 44)}
                />
              </ScrollView>
            ) : (
              <Text style={styles.emptyText}>Sem dados mensais disponíveis.</Text>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 20,
  },
  header: {
    marginTop: 10,
    marginBottom: 15,
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 12,
  },
  loader: {
    marginTop: 50,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  resumoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 24,
  },
  chartContainer: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
  },
  chartTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  emptyText: {
    color: colors.muted,
    textAlign: 'center',
    paddingVertical: 24,
    fontStyle: 'italic',
  },
  heatText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  heatSub: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 4,
  },
});
