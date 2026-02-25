import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

interface Turno {
  id: number;
  start_time: string; // Mudamos de 'data' para o nome real da coluna
  end_time: string;   // Adicionado para calcular a duração
  total_faturado: number;
  total_km: number;
  total_viagens: number;
  ganhos_por_app: string;
}

export default function FinanceiroScreen() {
  const [historico, setHistorico] = useState<Turno[]>([]);
  const [loading, setLoading] = useState(true);

  const carregarHistorico = async () => {
    try {
      setLoading(true);
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

      // Atualizei a query para trazer start_time e end_time
      const result = await db.getAllAsync<Turno>(`
        SELECT 
          s.id, 
          s.start_time,
          s.end_time,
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
    } catch (error) {
      console.error("Erro ao carregar financeiro:", error);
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
    const diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    return `${dia}/${mes} - ${diasSemana[data.getDay()]}`;
  };

  // 🕒 Função Nova: Calcula horas e minutos trabalhados
  const calcularDuracao = (inicio: string, fim: string) => {
    const dataInicio = new Date(inicio);
    const dataFim = new Date(fim);
    
    // Diferença em milissegundos
    const diffMs = dataFim.getTime() - dataInicio.getTime();
    
    // Converte para horas e minutos
    const totalMinutos = Math.floor(diffMs / 60000);
    const horas = Math.floor(totalMinutos / 60);
    const minutos = totalMinutos % 60;

    return `${horas}h ${minutos}m`;
  };

  const renderItem = ({ item }: { item: Turno }) => {
    const eficiencia = item.total_km > 0 ? (item.total_faturado / item.total_km).toFixed(2) : "0.00";
    const duracao = calcularDuracao(item.start_time, item.end_time);

    const apps = item.ganhos_por_app ? item.ganhos_por_app.split('|').map(p => {
      const [nome, valor] = p.split(':');
      return { nome, valor: parseFloat(valor) };
    }) : [];

    return (
      <View style={styles.card}>
        {/* Cabeçalho */}
        <View style={styles.cardHeader}>
          <View>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <Ionicons name="calendar-outline" size={18} color="#aaa" />
              <Text style={styles.dataText}>{formatarData(item.start_time)}</Text>
            </View>
            {/* Adicionei o Tempo aqui embaixo da data */}
            <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 4}}>
              <Ionicons name="time-outline" size={14} color="#666" />
              <Text style={styles.tempoText}>{duracao}</Text>
            </View>
          </View>
          <Text style={styles.totalValue}>R$ {item.total_faturado.toFixed(2)}</Text>
        </View>

        {/* Estatísticas */}
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>Rodagem</Text>
            <Text style={styles.statValue}>{item.total_km} Km</Text>
          </View>
          <View style={[styles.statItem, styles.statBorder]}>
            <Text style={styles.statLabel}>Viagens</Text>
            <Text style={styles.statValue}>{item.total_viagens}</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>R$ / Km</Text>
            <Text style={[styles.statValue, { color: parseFloat(eficiencia) > 2 ? '#4CD137' : '#E1B12C' }]}>
              {eficiencia}
            </Text>
          </View>
        </View>

        {/* Apps */}
        {apps.length > 0 && (
          <View style={styles.appsContainer}>
            {apps.map((app, index) => (
              <View key={index} style={styles.appTag}>
                <Text style={styles.appTagName}>{app.nome}</Text>
                <Text style={styles.appTagValue}>R$ {app.valor.toFixed(0)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Histórico de Ganhos</Text>
        <Text style={styles.subtitle}>Acompanhe sua evolução diária</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={historico}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="documents-outline" size={50} color="#444" />
              <Text style={styles.emptyText}>Sem registros ainda.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 10, marginBottom: 20 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 14, color: '#aaa' },
  
  card: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 15, marginBottom: 15, borderWidth: 1, borderColor: '#333' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 15 },
  dataText: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginLeft: 6 },
  tempoText: { color: '#888', fontSize: 13, marginLeft: 6, fontWeight: '500' }, // Estilo novo para o tempo
  totalValue: { color: '#4CD137', fontSize: 22, fontWeight: 'bold' },

  statsRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#252525', borderRadius: 8, padding: 10, marginBottom: 15 },
  statItem: { flex: 1, alignItems: 'center' },
  statBorder: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#333' },
  statLabel: { color: '#888', fontSize: 10, textTransform: 'uppercase' },
  statValue: { color: '#fff', fontSize: 14, fontWeight: 'bold', marginTop: 2 },

  appsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, borderTopWidth: 1, borderTopColor: '#333', paddingTop: 10 },
  appTag: { flexDirection: 'row', backgroundColor: '#333', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 15, alignItems: 'center' },
  appTagName: { color: '#aaa', fontSize: 12, marginRight: 5 },
  appTagValue: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  emptyState: { alignItems: 'center', marginTop: 50 },
  emptyText: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginTop: 10 },
});