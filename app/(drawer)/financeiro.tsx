import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BarChart, LineChart, PieChart } from "react-native-gifted-charts";

interface Turno { type: 'RECEITA'; id: number; date: string; amount: number; description: string; details: string; }
interface Despesa { type: 'DESPESA'; id: number; date: string; amount: number; description: string; details: string; is_personal: boolean; }
interface Abastecimento { type: 'COMBUSTIVEL'; id: number; date: string; amount: number; description: string; details: string; }

type Transacao = Turno | Despesa | Abastecimento;

export default function FinanceiroScreen() {
  const [abaAtiva, setAbaAtiva] = useState<'extrato' | 'relatorios'>('extrato');
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [loading, setLoading] = useState(true);

  // ESTADO DE FILTRO DE DATA 📅
  const [dataFiltro, setDataFiltro] = useState(new Date());

  // Estados Gráficos
  const [dadosPizza, setDadosPizza] = useState<any[]>([]);
  const [dadosBarras, setDadosBarras] = useState<any[]>([]);
  const [dadosLinha, setDadosLinha] = useState<any[]>([]);
  const [resumo, setResumo] = useState({ receita: 0, despesaCarro: 0, despesaPessoal: 0, lucroOp: 0 });

  // Formata o mês para o SQL (YYYY-MM)
  const getMesSQL = (date: Date) => {
    return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
  };

  // Formata para exibir na tela (Fevereiro 2026)
  const getMesFormatado = (date: Date) => {
    return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  };

  const mudarMes = (direcao: number) => {
    const novaData = new Date(dataFiltro);
    novaData.setMonth(novaData.getMonth() + direcao);
    setDataFiltro(novaData);
    // O useEffect vai disparar o carregarDados automaticamente
  };

  const carregarDados = async () => {
    try {
      setLoading(true);
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      const mesAlvo = getMesSQL(dataFiltro); // '2026-02', por exemplo

      console.log("Carregando dados para:", mesAlvo);

      // 1. Receitas (Filtrando pelo mês selecionado)
      const shifts = await db.getAllAsync<any>(`
        SELECT s.id, s.start_time as date, 
        (SELECT SUM(amount) FROM rides WHERE shift_id = s.id) as amount,
        (SELECT GROUP_CONCAT(DISTINCT platform) FROM rides WHERE shift_id = s.id) as platforms,
        (s.end_km - s.start_km) || 'km • ' || (SELECT COUNT(*) FROM rides WHERE shift_id = s.id) || ' viagens' as details
        FROM shifts s 
        WHERE s.end_time IS NOT NULL AND strftime('%Y-%m', s.start_time) = ?
      `, [mesAlvo]);

      // 2. Despesas
      const expenses = await db.getAllAsync<any>(`
        SELECT id, date, amount, category as description, description as details, is_personal 
        FROM expenses
        WHERE strftime('%Y-%m', date) = ?
      `, [mesAlvo]);

      // 3. Combustível
      const fuel = await db.getAllAsync<any>(`
        SELECT id, date, total_paid as amount, 'Abastecimento' as description, 
        liters || 'L • R$ ' || printf('%.2f', price_per_liter) || '/L' as details 
        FROM fuel_logs
        WHERE strftime('%Y-%m', date) = ?
      `, [mesAlvo]);

      // 4. Extrato Unificado
      const listaUnificada: Transacao[] = [
        ...shifts.map(s => ({ type: 'RECEITA', ...s, description: s.platforms || 'Vários Apps', amount: s.amount || 0 } as Turno)),
        ...expenses.map(e => ({ type: 'DESPESA', ...e, is_personal: e.is_personal === 1 } as Despesa)),
        ...fuel.map(f => ({ type: 'COMBUSTIVEL', ...f } as Abastecimento)),
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      setTransacoes(listaUnificada);

      // 5. Cálculos de Resumo (Já filtrados pelo SQL)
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

      // --- GRÁFICOS ---

      // A. Barras
      setDadosBarras([
        { value: receitaMes, label: 'Entradas', frontColor: '#4CD137' },
        { value: despesasCarroMes, label: 'Carro', frontColor: '#FF4757' },
        { value: despesasPessoalMes, label: 'Pessoal', frontColor: '#FFA502' },
      ]);

      // B. Pizza (Apps) - Precisa filtrar rides por mês também
      const resultApps = await db.getAllAsync<{ platform: string, total: number }>(`
        SELECT platform, SUM(amount) as total 
        FROM rides 
        WHERE strftime('%Y-%m', timestamp) = ?
        GROUP BY platform 
        ORDER BY total DESC
      `, [mesAlvo]);

      const cores = ['#4CD137', '#00A8FF', '#9C88FF', '#E1B12C', '#FF4757'];
      setDadosPizza(resultApps.map((item, index) => ({
        value: item.total, color: cores[index % cores.length], text: item.platform, shiftTextY: -10,
      })));

      // C. Linha (Evolução Diária)
      const receitasPorDia = shifts.reduce((acc: any, curr: any) => {
        const dia = new Date(curr.date).getDate().toString();
        acc[dia] = (acc[dia] || 0) + curr.amount;
        return acc;
      }, {});
      
      // Ordena os dias
      const diasOrdenados = Object.keys(receitasPorDia).sort((a, b) => parseInt(a) - parseInt(b));

      const dadosLinhaFormatados = diasOrdenados.map(dia => ({
        value: receitasPorDia[dia],
        label: dia,
        dataPointText: receitasPorDia[dia].toFixed(0)
      }));

      setDadosLinha(dadosLinhaFormatados);

    } catch (error) { console.error(error); } finally { setLoading(false); }
  };

  // Recarrega sempre que mudar a data ou entrar na tela
  useFocusEffect(useCallback(() => { carregarDados(); }, [dataFiltro]));

  const formatarData = (iso: string) => {
    const data = new Date(iso);
    return `${data.getDate().toString().padStart(2, '0')}/${(data.getMonth() + 1).toString().padStart(2, '0')}`;
  };

  const renderExtratoItem = ({ item }: { item: Transacao }) => {
    let iconName: any = 'cash-outline';
    let iconColor = '#4CD137';
    let amountColor = '#4CD137';
    let sinal = '+';

    if (item.type === 'DESPESA') {
      iconName = 'wallet-outline';
      if (item.is_personal) { iconColor = '#FFA502'; amountColor = '#FFA502'; } 
      else { iconColor = '#FF4757'; amountColor = '#FF4757'; }
      sinal = '-';
    } else if (item.type === 'COMBUSTIVEL') {
      iconName = 'color-fill-outline'; iconColor = colors.warning; amountColor = colors.warning; sinal = '-';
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
          <Text style={[styles.amountText, { color: amountColor }]}>{sinal} R$ {item.amount.toFixed(2)}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Gestão Financeira</Text>
        
        {/* NAVEGADOR DE MESES (NOVO) */}
        <View style={styles.monthSelector}>
          <TouchableOpacity onPress={() => mudarMes(-1)} style={styles.navButton}>
            <Ionicons name="chevron-back" size={24} color="#fff" />
          </TouchableOpacity>
          
          <Text style={styles.monthLabel}>{getMesFormatado(dataFiltro)}</Text>
          
          <TouchableOpacity onPress={() => mudarMes(1)} style={styles.navButton}>
            <Ionicons name="chevron-forward" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabsContainer}>
        <TouchableOpacity style={[styles.tabButton, abaAtiva === 'extrato' && styles.tabActive]} onPress={() => setAbaAtiva('extrato')}><Text style={[styles.tabText, abaAtiva === 'extrato' && styles.tabTextActive]}>Extrato</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, abaAtiva === 'relatorios' && styles.tabActive]} onPress={() => setAbaAtiva('relatorios')}><Text style={[styles.tabText, abaAtiva === 'relatorios' && styles.tabTextActive]}>Relatórios</Text></TouchableOpacity>
      </View>

      {loading ? <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 50 }} /> : (
        <>
          {abaAtiva === 'extrato' ? (
            <FlatList 
              data={transacoes} 
              keyExtractor={(item) => item.type + item.id} 
              renderItem={renderExtratoItem} 
              contentContainerStyle={{ paddingBottom: 20 }} 
              ListEmptyComponent={<Text style={styles.emptyText}>Sem dados neste mês.</Text>}
            />
          ) : (
            <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
              
              {/* RESUMO (GRID 2x2) */}
              <View style={styles.resumoContainer}>
                <Text style={styles.sectionTitle}>Balanço ({getMesFormatado(dataFiltro)})</Text>
                <View style={styles.gridResumo}>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Faturamento</Text>
                    <Text style={[styles.resumoValue, { color: '#4CD137' }]}>R$ {resumo.receita.toFixed(0)}</Text>
                  </View>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Lucro Oficina</Text>
                    <Text style={[styles.resumoValue, { color: '#4CD137' }]}>R$ {resumo.lucroOp.toFixed(0)}</Text>
                  </View>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Custo Carro</Text>
                    <Text style={[styles.resumoValue, { color: '#FF4757' }]}>R$ {resumo.despesaCarro.toFixed(0)}</Text>
                  </View>
                  <View style={styles.resumoItem}>
                    <Text style={styles.resumoLabel}>Gastos Pessoais</Text>
                    <Text style={[styles.resumoValue, { color: '#FFA502' }]}>R$ {resumo.despesaPessoal.toFixed(0)}</Text>
                  </View>
                </View>
              </View>

              {/* GRÁFICO LINHA */}
              <View style={styles.chartContainer}>
                <Text style={styles.chartTitle}>Evolução Diária</Text>
                {dadosLinha.length > 0 ? (
                  <LineChart 
                    data={dadosLinha} 
                    color="#4CD137" 
                    thickness={3} 
                    dataPointsColor="#4CD137"
                    xAxisLabelTextStyle={{ color: '#ccc', fontSize: 10 }}
                    yAxisTextStyle={{ color: '#ccc', fontSize: 10 }}
                    yAxisThickness={0}
                    xAxisThickness={1}
                    xAxisColor="#333"
                    hideRules
                    initialSpacing={20}
                  />
                ) : <Text style={styles.emptyText}>Sem dados de dias trabalhados.</Text>}
              </View>

              {/* GRÁFICO BARRAS */}
              <View style={styles.chartContainer}>
                <Text style={styles.chartTitle}>Entradas vs Saídas</Text>
                <BarChart 
                  data={dadosBarras} 
                  barWidth={40} 
                  barBorderRadius={4} 
                  frontColor="lightgray" 
                  yAxisThickness={0} 
                  xAxisThickness={0} 
                  yAxisTextStyle={{ color: '#ccc' }} 
                  xAxisLabelTextStyle={{ color: '#ccc' }} 
                  isAnimated 
                  noOfSections={4}
                />
              </View>

              {/* GRÁFICO PIZZA */}
              <View style={styles.chartContainer}>
                <Text style={styles.chartTitle}>Distribuição por App</Text>
                {dadosPizza.length > 0 ? (
                  <>
                    <View style={{ alignItems: 'center' }}>
                      <PieChart data={dadosPizza} donut showGradient sectionAutoFocus radius={80} innerRadius={50} innerCircleColor={'#1E1E1E'} 
                        centerLabelComponent={() => <View style={{ justifyContent: 'center', alignItems: 'center' }}><Text style={{ color: 'white', fontSize: 16, fontWeight: 'bold' }}>Total</Text></View>} />
                    </View>
                    <View style={styles.legendContainer}>
                      {dadosPizza.map((item, index) => (
                        <View key={index} style={styles.legendItem}><View style={[styles.legendColor, { backgroundColor: item.color }]} /><Text style={styles.legendText}>{item.text}</Text></View>
                      ))}
                    </View>
                  </>
                ) : <Text style={styles.emptyText}>Sem corridas neste mês.</Text>}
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
  screenTitle: { fontSize: 26, fontWeight: 'bold', color: '#fff', marginBottom: 10 },
  
  // Month Selector
  monthSelector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#1E1E1E', padding: 10, borderRadius: 12, marginBottom: 10 },
  monthLabel: { color: '#fff', fontSize: 18, fontWeight: 'bold', textTransform: 'capitalize' },
  navButton: { padding: 5 },

  tabsContainer: { flexDirection: 'row', backgroundColor: '#1E1E1E', borderRadius: 10, padding: 4, marginBottom: 20 },
  tabButton: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: '#333' },
  tabText: { color: '#666', fontWeight: 'bold' },
  tabTextActive: { color: '#fff' },
  
  card: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 15, marginBottom: 10 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  cardDetail: { color: '#aaa', fontSize: 12, marginTop: 2 },
  cardDate: { color: '#666', fontSize: 10, marginTop: 4 },
  amountText: { fontSize: 16, fontWeight: 'bold' },
  
  resumoContainer: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 20, marginBottom: 20 },
  sectionTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 15 },
  gridResumo: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 15 },
  resumoItem: { width: '45%', backgroundColor: '#2C2C2C', padding: 10, borderRadius: 8, alignItems: 'center' },
  resumoLabel: { color: '#aaa', fontSize: 12, marginBottom: 5 },
  resumoValue: { fontSize: 16, fontWeight: 'bold' },
  
  chartContainer: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 20, marginBottom: 20 },
  chartTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 20 },
  legendContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 20, gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 10 },
  legendColor: { width: 10, height: 10, borderRadius: 5, marginRight: 5 },
  legendText: { color: '#ccc', fontSize: 12 },

  emptyText: { color: '#666', textAlign: 'center', marginTop: 40, fontStyle: 'italic' },
});