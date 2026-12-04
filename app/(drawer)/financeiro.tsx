import { PendingChargeCost } from '@/components/PendingChargeCost';
import RouteSummaryModal from '@/components/RouteSummaryModal';
import { measuredRouteDistanceKm, readWorkShiftRoute, type RouteMapPoint } from '@/utils/trackingRoute';
import MonthSelector from '@/components/MonthSelector';
import TransactionCard from '@/components/TransactionCard';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
    getFinancialDataByMonth, getShiftById,
    getMesSQL
} from '@/database/services';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
    ActivityIndicator, Alert,
    FlatList,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { BarChart, LineChart, PieChart } from "react-native-gifted-charts";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface Turno { kind: string; type: 'RECEITA'; id: number; date: string; amount: number; description: string; details: string; }
interface Despesa { type: 'DESPESA'; id: number; date: string; amount: number; description: string; details: string | null; is_personal: boolean; }
interface Abastecimento { price_pending: number; type: 'COMBUSTIVEL'; id: number; date: string; amount: number; description: string; details: string; }

type Transacao = Turno | Despesa | Abastecimento;

export default function FinanceiroScreen() {
  const insets = useSafeAreaInsets();
  const { veiculoAtivo, atualizarDados } = useData();
  const [abaAtiva, setAbaAtiva] = useState<'extrato' | 'relatorios'>('extrato');
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [route, setRoute] = useState<{ points: RouteMapPoint[]; distance: number; start: number; end: number | null } | null>(null);
  const openShiftRoute = async (id: number) => {
    try {
      const shift = await getShiftById(id);
      const points = readWorkShiftRoute(shift?.route_polyline);
      if (!shift || !points.length) {
        Alert.alert('Trajeto indisponível', 'Este turno não possui coordenadas GPS disponíveis.');
        return;
      }
      setRoute({ points, distance: measuredRouteDistanceKm(points, true), start: shift.start_km, end: shift.end_km });
    } catch {
      Alert.alert('Erro', 'Não foi possível abrir o trajeto do turno.');
    }
  };
  const [loading, setLoading] = useState(true);
  const [dataFiltro, setDataFiltro] = useState(new Date());

  const [dadosPizza, setDadosPizza] = useState<{ value: number; color: string; text: string; shiftTextY: number }[]>([]);
  const [dadosBarras, setDadosBarras] = useState<{ value: number; label: string; frontColor: string }[]>([]);
  const [dadosLinha, setDadosLinha] = useState<{ value: number; label: string; dataPointText: string }[]>([]);
  const [resumo, setResumo] = useState({ receita: 0, despesaCarro: 0, despesaPessoal: 0, lucroOp: 0 });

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

      const { shifts, expenses, fuelLogs, platformTotals } = await getFinancialDataByMonth(mesAlvo, veiculoAtivo?.id);

      const listaUnificada: Transacao[] = [
        ...shifts.map(s => ({ type: 'RECEITA' as const, ...s, description: s.activity || s.platforms || 'Registro sem receita' })),
        ...expenses.map(e => ({ type: 'DESPESA' as const, ...e, is_personal: e.is_personal === 1 })),
        ...fuelLogs.map(f => ({ type: 'COMBUSTIVEL' as const, ...f })),
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      setTransacoes(listaUnificada);

      const receitaMes = listaUnificada.filter(t => t.type === 'RECEITA').reduce((acc, t) => acc + t.amount, 0);

      const despesasCarroMes = listaUnificada
        .filter(t => (t.type === 'COMBUSTIVEL') || (t.type === 'DESPESA' && !t.is_personal))
        .reduce((acc, t) => acc + t.amount, 0);

      const despesasPessoalMes = listaUnificada
        .filter(t => t.type === 'DESPESA' && t.is_personal)
        .reduce((acc, t) => acc + t.amount, 0);

      setResumo({
        receita: receitaMes,
        despesaCarro: despesasCarroMes,
        despesaPessoal: despesasPessoalMes,
        lucroOp: receitaMes - despesasCarroMes
      });

      setDadosBarras([
        { value: receitaMes, label: 'Entradas', frontColor: colors.primary },
        { value: despesasCarroMes, label: 'Carro', frontColor: colors.danger },
        { value: despesasPessoalMes, label: 'Pessoal', frontColor: colors.personal },
      ]);

      setDadosPizza(platformTotals.map((item, index) => ({
        value: item.total,
        color: colors.chartPalette[index % colors.chartPalette.length],
        text: item.platform,
        shiftTextY: -10,
      })));

      const receitasPorDia: Record<string, number> = {};
      for (const curr of shifts) {
        const dia = new Date(curr.date).getDate().toString();
        receitasPorDia[dia] = (receitasPorDia[dia] || 0) + (curr.amount || 0);
      }

      const diasOrdenados = Object.keys(receitasPorDia).sort((a, b) => parseInt(a) - parseInt(b));

      const dadosLinhaFormatados = diasOrdenados.map(dia => ({
        value: receitasPorDia[dia],
        label: dia,
        dataPointText: receitasPorDia[dia].toFixed(0)
      }));

      setDadosLinha(dadosLinhaFormatados);
    } catch (error) {
      logger.error({ context: 'Financeiro.carregarDados', message: 'Falha ao carregar dados financeiros.', error });
    } finally {
      setLoading(false);
    }
  }, [dataFiltro, veiculoAtivo?.id]);

  useFocusEffect(useCallback(() => { carregarDados(); }, [carregarDados]));

  const formatarData = (iso: string) => {
    const data = new Date(iso);
    return `${data.getDate().toString().padStart(2, '0')}/${(data.getMonth() + 1).toString().padStart(2, '0')}`;
  };

  const renderExtratoItem = ({ item }: { item: Transacao }) => {
    let iconName: React.ComponentProps<typeof Ionicons>['name'] = 'cash-outline';
    let iconColor = colors.primary;
    let amountColor = colors.primary;
    let sinal: '+' | '-' = '+';

    if (item.type === 'DESPESA') {
      iconName = 'wallet-outline';
      if (item.is_personal) {
        iconColor = colors.personal;
        amountColor = colors.personal;
      } else {
        iconColor = colors.danger;
        amountColor = colors.danger;
      }
      sinal = '-';
    } else if (item.type === 'COMBUSTIVEL') {
      iconName = 'color-fill-outline';
      iconColor = colors.warning;
      amountColor = colors.warning;
      sinal = '-';
    }

    const card = (
      <TransactionCard
        iconName={iconName}
        iconColor={iconColor}
        description={item.description}
        details={item.details ?? 'Sem detalhes'}
        date={formatarData(item.date)}
        amount={item.amount}
        amountPending={item.type === 'COMBUSTIVEL' && Boolean(item.price_pending)}
        amountColor={amountColor}
        sinal={sinal}
      />
    );
    if (item.type === 'COMBUSTIVEL' && item.price_pending) {
      return <View>{card}<PendingChargeCost id={-item.id} onSaved={async () => { await atualizarDados(); await carregarDados(); }} /></View>;
    }
    if (item.type !== 'RECEITA' || item.kind !== 'work_shift') return card;
    return (
      <View>
        {card}
        <TouchableOpacity accessibilityRole="button" onPress={() => void openShiftRoute(item.id)}>
          <Text style={{ color: colors.primary, padding: 8 }}>Ver trajeto do turno</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {route && (
        <RouteSummaryModal visible readOnly selectableWorkSegments title="Trajeto do turno" onClose={() => setRoute(null)}
          onConfirm={() => {}} routeCoordinates={route.points} distanciaGpsKm={route.distance}
          kmInicial={route.start} kmFinalRegistrada={route.end} />
      )}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Gestão Financeira</Text>
        <MonthSelector
          formattedMonth={getMesFormatado(dataFiltro)}
          onPrev={() => mudarMes(-1)}
          onNext={() => mudarMes(1)}
        />
      </View>

      <View style={styles.tabsContainer}>
        <TouchableOpacity style={[styles.tabButton, abaAtiva === 'extrato' && styles.tabActive]} onPress={() => setAbaAtiva('extrato')}>
          <Text style={[styles.tabText, abaAtiva === 'extrato' && styles.tabTextActive]}>Extrato</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, abaAtiva === 'relatorios' && styles.tabActive]} onPress={() => setAbaAtiva('relatorios')}>
          <Text style={[styles.tabText, abaAtiva === 'relatorios' && styles.tabTextActive]}>Relatórios</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <>
          {abaAtiva === 'extrato' ? (
            <FlatList
              data={transacoes}
              keyExtractor={(item) => item.type + item.id}
              renderItem={renderExtratoItem}
              contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 16) + 20 }]}
              ListEmptyComponent={<Text style={styles.emptyText}>Sem dados neste mês.</Text>}
            />
          ) : (
            <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 30 }]}>
              <View style={styles.resumoContainer}>
                <Text style={styles.sectionTitle}>Balanço ({getMesFormatado(dataFiltro)})</Text>
                <View style={styles.gridResumo}>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Faturamento</Text>
                    <Text style={[styles.resumoValue, { color: colors.primary }]}>R$ {resumo.receita.toFixed(0)}</Text>
                  </View>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Lucro Operacional</Text>
                    <Text style={[styles.resumoValue, { color: colors.primary }]}>R$ {resumo.lucroOp.toFixed(0)}</Text>
                  </View>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Custo Carro</Text>
                    <Text style={[styles.resumoValue, { color: colors.danger }]}>R$ {resumo.despesaCarro.toFixed(0)}</Text>
                  </View>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Gastos Pessoais</Text>
                    <Text style={[styles.resumoValue, { color: colors.personal }]}>R$ {resumo.despesaPessoal.toFixed(0)}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.chartContainer}>
                <Text style={styles.chartTitle}>Evolução Diária</Text>
                {dadosLinha.length > 0 ? (
                  <LineChart
                    data={dadosLinha}
                    color={colors.primary}
                    thickness={3}
                    dataPointsColor={colors.primary}
                    xAxisLabelTextStyle={{ color: colors.chartMuted, fontSize: 10 }}
                    yAxisTextStyle={{ color: colors.chartMuted, fontSize: 10 }}
                    yAxisThickness={0}
                    xAxisThickness={1}
                    xAxisColor={colors.inputBackground}
                    hideRules
                    initialSpacing={20}
                  />
                ) : (
                  <Text style={styles.emptyText}>Sem dados de dias trabalhados.</Text>
                )}
              </View>

              <View style={styles.chartContainer}>
                <Text style={styles.chartTitle}>Entradas vs Saídas</Text>
                <BarChart
                  data={dadosBarras}
                  barWidth={40}
                  barBorderRadius={4}
                  frontColor="lightgray"
                  yAxisThickness={0}
                  xAxisThickness={0}
                  yAxisTextStyle={{ color: colors.chartMuted }}
                  xAxisLabelTextStyle={{ color: colors.chartMuted }}
                  isAnimated
                  noOfSections={4}
                />
              </View>

              <View style={styles.chartContainer}>
                <Text style={styles.chartTitle}>Distribuição por App</Text>
                {dadosPizza.length > 0 ? (
                  <>
                    <View style={styles.pieWrapper}>
                      <PieChart
                        data={dadosPizza}
                        donut
                        showGradient
                        sectionAutoFocus
                        radius={80}
                        innerRadius={50}
                        innerCircleColor={colors.surface}
                        centerLabelComponent={() => (
                          <View style={styles.pieCenter}>
                            <Text style={styles.pieCenterText}>Total</Text>
                          </View>
                        )}
                      />
                    </View>
                    <View style={styles.legendContainer}>
                      {dadosPizza.map((item, index) => (
                        <View key={index} style={styles.legendItem}>
                          <View style={[styles.legendColor, { backgroundColor: item.color }]} />
                          <Text style={styles.legendText}>{item.text}</Text>
                        </View>
                      ))}
                    </View>
                  </>
                ) : (
                  <Text style={styles.emptyText}>Sem corridas neste mês.</Text>
                )}
              </View>
            </ScrollView>
          )}
        </>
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
    marginBottom: 10,
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 4,
    marginBottom: 20,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: colors.inputBackground,
  },
  tabText: {
    color: colors.muted,
    fontWeight: 'bold',
  },
  tabTextActive: {
    color: colors.text,
  },
  loader: {
    marginTop: 50,
  },
  listContent: {
    paddingBottom: 20,
  },
  scrollContent: {
    paddingBottom: 30,
  },
  resumoContainer: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  gridResumo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 15,
  },
  resumoItem: {
    width: '45%',
    backgroundColor: colors.surfaceElevated,
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  resumoLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 5,
  },
  resumoValue: {
    fontSize: 16,
    fontWeight: 'bold',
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
    marginBottom: 20,
  },
  pieWrapper: {
    alignItems: 'center',
  },
  pieCenter: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  pieCenterText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
  },
  legendContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 20,
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  legendColor: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 5,
  },
  legendText: {
    color: colors.chartMuted,
    fontSize: 12,
  },
  emptyText: {
    color: colors.muted,
    textAlign: 'center',
    marginTop: 40,
    fontStyle: 'italic',
  },
});
