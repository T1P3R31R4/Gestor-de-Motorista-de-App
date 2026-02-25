import DashboardCard from '@/components/DashboardCard';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function HomeScreen() {
  const router = useRouter();
  const { dados, getCustoPorKm, turnoAbertoId } = useData();

  const custoKm = getCustoPorKm ? getCustoPorKm() : "0.00";

  // Cálculo da Meta (Baseada no Lucro ou no Caixa? Geralmente Caixa, mas pode ser Lucro)
  // Vamos manter Caixa por enquanto.
  const progressoMeta = dados.metaMensal > 0 ? (dados.caixaAtual / dados.metaMensal) : 0;
  const porcentagemMeta = Math.min(100, Math.round(progressoMeta * 100));

  const getCorCusto = () => {
    const valor = parseFloat(custoKm);
    if (valor > 1.00) return colors.danger;
    if (valor > 0.70) return colors.warning;
    return colors.primary;
  };

  // Cor do Lucro (Verde se positivo, Vermelho se negativo/prejuízo)
  const corLucro = dados.lucroLiquido >= 0 ? '#4CD137' : '#FF4757';

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <StatusBar barStyle="light-content" backgroundColor="#121212" />

      <View style={styles.header}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={styles.greeting}>Uber Lucrativo</Text>
            <Text style={styles.subGreeting}>Resumo do Mês</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/configuracoes')}>
            <Ionicons name="settings-outline" size={24} color="#aaa" />
          </TouchableOpacity>
        </View>

        {/* Barra de Progresso da Meta */}
        <View style={styles.goalContainer}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
            <Text style={styles.goalText}>Meta de Faturamento: R$ {dados.metaMensal}</Text>
            <Text style={[styles.goalText, { color: '#4CD137' }]}>{porcentagemMeta}%</Text>
          </View>
          <View style={styles.progressBarBackground}>
            <View style={[styles.progressBarFill, { width: `${porcentagemMeta}%` }]} />
          </View>
        </View>
      </View>

      {dados ? (
        <View style={styles.grid}>
          {/* LINHA 1: O "Dinheiro" */}
          <DashboardCard
            title="Faturamento"
            value={dados.caixaAtual?.toFixed(2)}
            unit="R$"
            alertColor={colors.primary}
          />
          <DashboardCard
            title="Lucro Líquido"
            value={dados.lucroLiquido?.toFixed(2)}
            unit="R$"
            alertColor={corLucro} // Fica vermelho se tiver prejuízo
          />

          {/* LINHA 2: Operacional */}
          <DashboardCard
            title="Gastos (Comb+Desp)"
            value={dados.gastosTotais?.toFixed(2)}
            unit="R$"
            alertColor="#FF6B6B"
          />
          <DashboardCard
            title="Horas Trabalhadas"
            value={dados.horasTrabalhadasMes}
            unit=""
          />

          {/* LINHA 3: Eficiência */}
          <DashboardCard
            title="Custo por Km"
            value={custoKm}
            unit="R$"
            alertColor={getCorCusto()}
          />
          <DashboardCard
            title="Consumo Médio"
            value={`${dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado} Km/L`}
            unit={dados.consumoMedio > 0 ? "" : "(Est.)"}
          />
        </View>
      ) : (
        <Text style={{ color: 'white' }}>Carregando dados...</Text>
      )}

      {/* ÁREA DE AÇÃO */}
      <View style={styles.actionsContainer}>

        {/* BOTÃO 1: Turno */}
        {!turnoAbertoId ? (
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: '#4CD137' }]}
            onPress={() => router.push('/iniciar-dia')}
            activeOpacity={0.7}
          >
            <Ionicons name="car-sport" size={24} color="black" style={{ marginRight: 10 }} />
            <Text style={styles.actionButtonText}>INICIAR TURNO</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: '#FF4757' }]}
            onPress={() => router.push('/fechar-dia')}
            activeOpacity={0.7}
          >
            <Ionicons name="stop-circle-outline" size={24} color="white" style={{ marginRight: 10 }} />
            <Text style={[styles.actionButtonText, { color: 'white' }]}>FINALIZAR TURNO</Text>
          </TouchableOpacity>
        )}

        {/* BOTÕES SECUNDÁRIOS */}
        <View style={{ flexDirection: 'row', gap: 15 }}>

          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.warning }]}
            onPress={() => router.push('/abastecer')}
            activeOpacity={0.7}
          >
            <Ionicons name="color-fill" size={20} color="black" style={{ marginRight: 8 }} />
            <Text style={[styles.actionButtonText, { fontSize: 16 }]}>ABASTECER</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton, { backgroundColor: '#3498DB' }]}
            onPress={() => router.push('/despesas')}
            activeOpacity={0.7}
          >
            <Ionicons name="wallet" size={20} color="white" style={{ marginRight: 8 }} />
            <Text style={[styles.actionButtonText, { fontSize: 16, color: 'white' }]}>DESPESAS</Text>
          </TouchableOpacity>

        </View>

      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 40, marginBottom: 20 },
  greeting: { color: '#fff', fontSize: 28, fontWeight: 'bold' },
  subGreeting: { color: '#aaa', fontSize: 16 },

  goalContainer: { marginTop: 15 },
  goalText: { color: '#aaa', fontSize: 12, fontWeight: 'bold' },
  progressBarBackground: { height: 8, backgroundColor: '#333', borderRadius: 4, marginTop: 5 },
  progressBarFill: { height: 8, backgroundColor: '#4CD137', borderRadius: 4 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },

  actionsContainer: { marginTop: 20, gap: 15 },

  actionButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },

  secondaryButton: {
    flex: 1,
    padding: 15,
  },

  actionButtonText: { color: '#000', fontSize: 18, fontWeight: 'bold', textTransform: 'uppercase' }
});