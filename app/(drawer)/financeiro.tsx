import { colors } from '@/constants/AppColors';
import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PieChart } from "react-native-gifted-charts"; // <--- A Biblioteca Nova

interface Turno {
  id: number;
  start_time: string;
  end_time: string;
  total_faturado: number;
  total_km: number;
  total_viagens: number;
  ganhos_por_app: string;
}

export default function FinanceiroScreen() {
  const [historico, setHistorico] = useState<Turno[]>([]);
  const [loading, setLoading] = useState(true);

  // Dados para o Gráfico
  const [dadosGrafico, setDadosGrafico] = useState<any[]>([]);
  const [totalGeral, setTotalGeral] = useState(0);

  const carregarHistorico = async () => {
    try {
      setLoading(true);
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

      // 1. Busca Histórico (Igual antes)
      const result = await db.getAllAsync<Turno>(`
        SELECT 
          s.id, s.start_time, s.end_time,
          (s.end_km - s.start_km) as total_km,
          COALESCE(SUM(r.amount), 0) as total_faturado,
          COALESCE(SUM(r.ride_count), 0) as total_viagens,
          GROUP_CONCAT(r.platform || ':' || r.amount, '|') as ganhos_por_app
        FROM shifts s
        LEFT JOIN rides r ON s.id = r.shift_id
        WHERE s.end_time IS NOT NULL
        GROUP BY s.id
        ORDER BY s.start_time DESC
      `);

      setHistorico(result);

      // 2. Processa dados para o Gráfico (Agrupa por App)
      // Query separada para somar tudo por plataforma
      const resultApps = await db.getAllAsync<{ platform: string, total: number }>(`
        SELECT platform, SUM(amount) as total 
        FROM rides 
        GROUP BY platform
        ORDER BY total DESC
      `);

      // Cores para os Apps
      const cores = ['#4CD137', '#00A8FF', '#9C88FF', '#E1B12C', '#FF4757'];

      let somaTotal = 0;
      const chartData = resultApps.map((item, index) => {
        somaTotal += item.total;
        return {
          value: item.total,
          color: cores[index % cores.length], // Cicla as cores
          text: `${item.platform}`, // Nome do App
          shiftTextY: -10, // Ajuste visual do texto
        };
      });

      setTotalGeral(somaTotal);
      setDadosGrafico(chartData);

    } catch (error) {
      console.error("Erro financeiro:", error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      carregarHistorico();
    }, [])
  );

  const formatarData = (isoString: string) => {
    const data = new Date(isoString);
    const dia = data.getDate().toString().padStart(2, '0');
    const mes = (data.getMonth() + 1).toString().padStart(2, '0');
    return `${dia}/${mes}`;
  };

  const renderItem = ({ item }: { item: Turno }) => {
    const eficiencia = item.total_km > 0 ? (item.total_faturado / item.total_km).toFixed(2) : "0.00";
    const apps = item.ganhos_por_app ? item.ganhos_por_app.split('|').map(p => {
      const [nome, valor] = p.split(':');
      return { nome, valor: parseFloat(valor) };
    }) : [];

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.dataText}>{formatarData(item.start_time)}</Text>
          <Text style={styles.totalValue}>R$ {item.total_faturado.toFixed(2)}</Text>
        </View>
        <View style={styles.statsRow}>
          <Text style={styles.statText}>{item.total_km} Km</Text>
          <Text style={styles.statText}>{item.total_viagens} Viagens</Text>
          <Text style={[styles.statText, { color: parseFloat(eficiencia) > 2 ? '#4CD137' : '#E1B12C' }]}>
            R$ {eficiencia}/Km
          </Text>
        </View>
      </View>
    );
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Financeiro</Text>
      </View>

      {/* GRÁFICO DE PIZZA */}
      {dadosGrafico.length > 0 ? (
        <View style={styles.chartContainer}>
          <Text style={styles.chartTitle}>Distribuição de Ganhos</Text>
          <View style={{ alignItems: 'center' }}>
            <PieChart
              data={dadosGrafico}
              donut
              showGradient
              sectionAutoFocus
              radius={90}
              innerRadius={60}
              innerCircleColor={'#1E1E1E'}
              centerLabelComponent={() => {
                return (
                  <View style={{ justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={{ color: 'white', fontSize: 20, fontWeight: 'bold' }}>Total</Text>
                    <Text style={{ color: 'white', fontSize: 14 }}>R$ {totalGeral.toFixed(0)}</Text>
                  </View>
                );
              }}
            />
          </View>
          {/* Legenda do Gráfico */}
          <View style={styles.legendContainer}>
            {dadosGrafico.map((item, index) => (
              <View key={index} style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: item.color }]} />
                <Text style={styles.legendText}>{item.text}: R$ {item.value.toFixed(0)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.chartContainer}>
          <Text style={{ color: '#aaa', textAlign: 'center', padding: 20 }}>
            Feche o primeiro dia para ver o gráfico! 📊
          </Text>
        </View>
      )}

      <Text style={styles.historyTitle}>Histórico Recente</Text>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        <FlatList
          data={historico}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          scrollEnabled={false} // A rolagem fica por conta do ScrollView pai
          contentContainerStyle={{ paddingBottom: 20 }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 10, marginBottom: 20 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff' },

  chartContainer: { backgroundColor: '#1E1E1E', borderRadius: 16, padding: 20, marginBottom: 30, alignItems: 'center' },
  chartTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 20, alignSelf: 'flex-start' },

  legendContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 20, gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 10 },
  legendColor: { width: 12, height: 12, borderRadius: 6, marginRight: 5 },
  legendText: { color: '#ccc', fontSize: 12 },

  historyTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginBottom: 15 },

  card: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 15, marginBottom: 10, borderLeftWidth: 4, borderLeftColor: colors.primary },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  dataText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  totalValue: { color: '#4CD137', fontSize: 18, fontWeight: 'bold' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statText: { color: '#aaa', fontSize: 12 },
});