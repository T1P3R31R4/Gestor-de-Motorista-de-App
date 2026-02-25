import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BarChart, PieChart } from "react-native-gifted-charts";

// --- Tipos de Dados ---
interface Turno {
  type: 'RECEITA';
  id: number;
  date: string;
  amount: number;
  description: string; // Ex: "Uber, 99"
  details: string;     // Ex: "150km • 12 viagens"
}

interface Despesa {
  type: 'DESPESA';
  id: number;
  date: string;
  amount: number;
  description: string; // Ex: "Manutenção"
  details: string;     // Ex: "Troca de Óleo"
}

interface Abastecimento {
  type: 'COMBUSTIVEL';
  id: number;
  date: string;
  amount: number;
  description: string; // "Abastecimento"
  details: string;     // Ex: "30L • R$ 5.59/L"
}

type Transacao = Turno | Despesa | Abastecimento;

export default function FinanceiroScreen() {
  const [abaAtiva, setAbaAtiva] = useState<'extrato' | 'relatorios'>('extrato');
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [loading, setLoading] = useState(true);

  // Estados para Gráficos
  const [dadosPizza, setDadosPizza] = useState<any[]>([]);
  const [dadosBarras, setDadosBarras] = useState<any[]>([]);
  const [resumo, setResumo] = useState({ receita: 0, despesa: 0, lucro: 0 });

  const carregarDados = async () => {
    try {
      setLoading(true);
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

      // 1. Buscar Turnos (Receitas)
      const shifts = await db.getAllAsync<any>(`
        SELECT s.id, s.start_time as date, 
        (SELECT SUM(amount) FROM rides WHERE shift_id = s.id) as amount,
        (SELECT GROUP_CONCAT(DISTINCT platform) FROM rides WHERE shift_id = s.id) as platforms,
        (s.end_km - s.start_km) || 'km • ' || (SELECT COUNT(*) FROM rides WHERE shift_id = s.id) || ' viagens' as details
        FROM shifts s WHERE s.end_time IS NOT NULL
      `);

      // 2. Buscar Despesas
      const expenses = await db.getAllAsync<any>(`
        SELECT id, date, amount, category as description, description as details FROM expenses
      `);

      // 3. Buscar Abastecimentos
      const fuel = await db.getAllAsync<any>(`
        SELECT id, date, total_paid as amount, 'Abastecimento' as description, 
        liters || 'L • R$ ' || printf('%.2f', price_per_liter) || '/L' as details 
        FROM fuel_logs
      `);

      // 4. Unificar e Ordenar (Extrato)
      const listaUnificada: Transacao[] = [
        ...shifts.map(s => ({ type: 'RECEITA', ...s, description: s.platforms || 'Vários Apps', amount: s.amount || 0 } as Turno)),
        ...expenses.map(e => ({ type: 'DESPESA', ...e } as Despesa)),
        ...fuel.map(f => ({ type: 'COMBUSTIVEL', ...f } as Abastecimento)),
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      setTransacoes(listaUnificada);

      // 5. Processar Dados para Relatórios (Mês Atual)
      const mesAtual = new Date().getMonth();
      const anoAtual = new Date().getFullYear();

      const transacoesMes = listaUnificada.filter(t => {
        const d = new Date(t.date);
        return d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
      });

      const receitaMes = transacoesMes.filter(t => t.type === 'RECEITA').reduce((acc, t) => acc + t.amount, 0);
      const despesaMes = transacoesMes.filter(t => t.type !== 'RECEITA').reduce((acc, t) => acc + t.amount, 0);

      setResumo({
        receita: receitaMes,
        despesa: despesaMes,
        lucro: receitaMes - despesaMes
      });

      // Gráfico de Barras (Receita x Despesa)
      setDadosBarras([
        { value: receitaMes, label: 'Entradas', frontColor: '#4CD137' },
        { value: despesaMes, label: 'Saídas', frontColor: '#FF4757' },
      ]);

      // Gráfico de Pizza (Apps) - Recalcula query específica para garantir precisão
      const resultApps = await db.getAllAsync<{ platform: string, total: number }>(`
        SELECT platform, SUM(amount) as total FROM rides GROUP BY platform ORDER BY total DESC
      `);
      const cores = ['#4CD137', '#00A8FF', '#9C88FF', '#E1B12C', '#FF4757'];
      setDadosPizza(resultApps.map((item, index) => ({
        value: item.total,
        color: cores[index % cores.length],
        text: item.platform,
        shiftTextY: -10,
      })));

    } catch (error) {
      console.error("Erro ao carregar financeiro:", error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      carregarDados();
    }, [])
  );

  const formatarData = (isoString: string) => {
    const data = new Date(isoString);
    return `${data.getDate().toString().padStart(2, '0')}/${(data.getMonth() + 1).toString().padStart(2, '0')}`;
  };

  const renderExtratoItem = ({ item }: { item: Transacao }) => {
    let iconName: any = 'cash-outline';
    let iconColor = '#4CD137';
    let amountColor = '#4CD137';
    let sinal = '+';

    if (item.type === 'DESPESA') {
      iconName = 'wallet-outline';
      iconColor = '#FF4757';
      amountColor = '#FF4757';
      sinal = '-';
    } else if (item.type === 'COMBUSTIVEL') {
      iconName = 'color-fill-outline';
      iconColor = colors.warning; // Amarelo
      amountColor = colors.warning;
      sinal = '-';
    }

    return (
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <View style={[styles.iconBox, { backgroundColor: iconColor + '20' }]}>
            <Ionicons name={iconName} size={24} color={iconColor} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.cardTitle}>{item.description}</Text>
            <Text style={styles.cardDetail}>{item.details}</Text>
            <Text style={styles.cardDate}>{formatarData(item.date)}</Text>
          </View>
          <Text style={[styles.amountText, { color: amountColor }]}>
            {sinal} R$ {item.amount.toFixed(2)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Cabeçalho */}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Gestão Financeira</Text>
      </View>

      {/* Seletor de Abas */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tabButton, abaAtiva === 'extrato' && styles.tabActive]}
          onPress={() => setAbaAtiva('extrato')}
        >
          <Text style={[styles.tabText, abaAtiva === 'extrato' && styles.tabTextActive]}>Extrato</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabButton, abaAtiva === 'relatorios' && styles.tabActive]}
          onPress={() => setAbaAtiva('relatorios')}
        >
          <Text style={[styles.tabText, abaAtiva === 'relatorios' && styles.tabTextActive]}>Relatórios</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 50 }} />
      ) : (
        <>
          {abaAtiva === 'extrato' ? (
            <FlatList
              data={transacoes}
              keyExtractor={(item) => item.type + item.id}
              renderItem={renderExtratoItem}
              contentContainerStyle={{ paddingBottom: 20 }}
              ListEmptyComponent={
                <Text style={styles.emptyText}>Nenhuma movimentação registrada.</Text>
              }
            />
          ) : (
            <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>

              {/* Card de Resumo do Mês */}
              <View style={styles.resumoContainer}>
                <Text style={styles.sectionTitle}>Balanço do Mês</Text>
                <View style={styles.resumoRow}>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Entradas</Text>
                    <Text style={[styles.resumoValue, { color: '#4CD137' }]}>R$ {resumo.receita.toFixed(0)}</Text>
                  </View>
                  <View style={styles.verticalDivider} />
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Saídas</Text>
                    <Text style={[styles.resumoValue, { color: '#FF4757' }]}>R$ {resumo.despesa.toFixed(0)}</Text>
                  </View>
                  <View style={styles.verticalDivider} />
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Lucro</Text>
                    <Text style={[styles.resumoValue, { color: resumo.lucro >= 0 ? '#4CD137' : '#FF4757' }]}>
                      R$ {resumo.lucro.toFixed(0)}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Gráfico de Barras */}
              <View style={styles.chartContainer}>
                <Text style={styles.chartTitle}>Comparativo Entradas vs Saídas</Text>
                <BarChart
                  data={dadosBarras}
                  barWidth={50}
                  noOfSections={4}
                  barBorderRadius={4}
                  frontColor="lightgray"
                  yAxisThickness={0}
                  xAxisThickness={0}
                  yAxisTextStyle={{ color: 'gray' }}
                  isAnimated
                />
              </View>

              {/* Gráfico de Pizza (Apps) */}
              <View style={styles.chartContainer}>
                <Text style={styles.chartTitle}>Distribuição por App (Total)</Text>
                <View style={{ alignItems: 'center' }}>
                  <PieChart
                    data={dadosPizza}
                    donut
                    showGradient
                    sectionAutoFocus
                    radius={80}
                    innerRadius={50}
                    innerCircleColor={'#1E1E1E'}
                    centerLabelComponent={() => {
                      return (
                        <View style={{ justifyContent: 'center', alignItems: 'center' }}>
                          <Text style={{ color: 'white', fontSize: 16, fontWeight: 'bold' }}>Total</Text>
                        </View>
                      );
                    }}
                  />
                </View>
                {/* Legenda */}
                <View style={styles.legendContainer}>
                  {dadosPizza.map((item, index) => (
                    <View key={index} style={styles.legendItem}>
                      <View style={[styles.legendColor, { backgroundColor: item.color }]} />
                      <Text style={styles.legendText}>{item.text}</Text>
                    </View>
                  ))}
                </View>
              </View>

            </ScrollView>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 10, marginBottom: 15 },
  screenTitle: { fontSize: 26, fontWeight: 'bold', color: '#fff' },

  // Tabs
  tabsContainer: { flexDirection: 'row', backgroundColor: '#1E1E1E', borderRadius: 10, padding: 4, marginBottom: 20 },
  tabButton: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: '#333' },
  tabText: { color: '#666', fontWeight: 'bold' },
  tabTextActive: { color: '#fff' },

  // Extrato Cards
  card: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 15, marginBottom: 10 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  cardDetail: { color: '#aaa', fontSize: 12, marginTop: 2 },
  cardDate: { color: '#666', fontSize: 10, marginTop: 4 },
  amountText: { fontSize: 16, fontWeight: 'bold' },

  // Relatórios
  resumoContainer: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 20, marginBottom: 20 },
  sectionTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 15 },
  resumoRow: { flexDirection: 'row', justifyContent: 'space-between' },
  resumoItem: { alignItems: 'center', flex: 1 },
  resumoLabel: { color: '#aaa', fontSize: 12, marginBottom: 5 },
  resumoValue: { fontSize: 18, fontWeight: 'bold' },
  verticalDivider: { width: 1, backgroundColor: '#333', height: '100%' },

  chartContainer: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 20, marginBottom: 20 },
  chartTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 20 },

  legendContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 20, gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 10 },
  legendColor: { width: 10, height: 10, borderRadius: 5, marginRight: 5 },
  legendText: { color: '#ccc', fontSize: 12 },

  emptyText: { color: '#666', textAlign: 'center', marginTop: 40, fontStyle: 'italic' },
});