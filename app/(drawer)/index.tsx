import DashboardCard from '@/components/DashboardCard';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { getAllSettings } from '@/database/services';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const HORAS_DIA_LIMITE = 12;

function formatHoursToHuman(totalHours: number): string {
  if (!Number.isFinite(totalHours) || totalHours <= 0) return '0h 00m';
  const h = Math.floor(totalHours);
  const m = Math.round((totalHours - h) * 60);
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

export default function HomeScreen() {
  const router = useRouter();
  const { dados, getCustoPorKm, turnoAbertoId, atualizarDados } = useData();
  const [nomeMotorista, setNomeMotorista] = useState<string>('');

  useFocusEffect(
    useCallback(() => {
      getAllSettings().then((s) => setNomeMotorista(s['driver_name'] || ''));
      void atualizarDados();
    }, [atualizarDados])
  );

  const custoKm = getCustoPorKm ? getCustoPorKm() : '0.00';

  const progressoMeta = dados.metaMensal > 0 ? dados.faturamento / dados.metaMensal : 0;
  const porcentagemMeta = Math.min(100, Math.round(progressoMeta * 100));

  const horasHoje = Math.max(dados.horasTrabalhadasHojeDecimal || 0, 0);
  const horasHojePct = (horasHoje / HORAS_DIA_LIMITE) * 100;
  const horasHojePctClamped = Math.min(100, Math.round(horasHojePct));
  const horasExcedidas = Math.max(horasHoje - HORAS_DIA_LIMITE, 0);
  const barraHorasColor = horasExcedidas > 0 ? colors.danger : colors.primary;

  const getCorCusto = () => {
    const valor = parseFloat(custoKm);
    if (valor > 1.0) return colors.danger;
    if (valor > 0.7) return colors.warning;
    return colors.primary;
  };

  const corLucroOp = dados.lucroOperacional >= 0 ? colors.primary : colors.danger;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />

      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>{nomeMotorista ? `Ola, ${nomeMotorista}` : 'Uber Lucrativo'}</Text>
            <Text style={styles.subGreeting}>Visao Geral do Negocio</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/configuracoes')}>
            <Ionicons name="settings-outline" size={24} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.goalContainer}>
          <View style={styles.goalRow}>
            <Text style={styles.goalText}>Meta: R$ {dados.metaMensal}</Text>
            <Text style={[styles.goalText, { color: colors.primary }]}>{porcentagemMeta}%</Text>
          </View>
          <View style={styles.progressBarBackground}>
            <View style={[styles.progressBarFill, { width: `${porcentagemMeta}%` }]} />
          </View>

          <View style={styles.goalRowHours}>
            <Text style={styles.goalText}>Horas trabalhadas hoje: {dados.horasTrabalhadasHoje}</Text>
            {horasExcedidas > 0 ? (
              <Text style={[styles.goalText, { color: colors.danger }]}>+{formatHoursToHuman(horasExcedidas)}</Text>
            ) : (
              <Text style={[styles.goalText, { color: colors.primary }]}>{horasHojePctClamped}%</Text>
            )}
          </View>
          <Text style={styles.hoursSuggestion}>Sugestao: trabalhar no maximo 12h por dia.</Text>
          <View style={styles.progressBarBackground}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${Math.min(100, horasHojePct)}%`, backgroundColor: barraHorasColor },
              ]}
            />
          </View>
        </View>
      </View>

      <View style={styles.mainContent}>
        <View style={styles.grid}>
          <DashboardCard
            title="Caixa Atual (Mao)"
            value={dados.saldoCaixa?.toFixed(2)}
            unit="R$"
            alertColor={dados.saldoCaixa >= 0 ? colors.text : colors.danger}
          />
          <DashboardCard
            title="Cofre (Lucro Operacional)"
            value={dados.lucroOperacional?.toFixed(2)}
            unit="R$"
            alertColor={corLucroOp}
          />

          <DashboardCard
            title="Faturamento Bruto"
            value={dados.faturamento?.toFixed(2)}
            unit="R$"
            alertColor={colors.primary}
          />
          <DashboardCard
            title="Gastos Totais (Car+Pes)"
            value={(dados.gastosCarro + dados.gastosPessoais)?.toFixed(2)}
            unit="R$"
            alertColor={colors.danger}
          />

          <DashboardCard title="Custo por Km" value={custoKm} unit="R$" alertColor={getCorCusto()} />
          <DashboardCard
            title="Consumo Medio"
            value={`${dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado} Km/L`}
            unit={dados.consumoMedio > 0 ? '' : '(Est.)'}
          />
        </View>
      </View>

      <View style={styles.actionsContainer}>
        {!turnoAbertoId ? (
          <TouchableOpacity
            style={[styles.actionButton, styles.actionPrimary]}
            onPress={() => router.push('/iniciar-dia')}
            activeOpacity={0.7}
          >
            <Ionicons name="car-sport" size={24} color={colors.textOnPrimary} style={styles.actionIcon} />
            <Text style={styles.actionButtonText}>INICIAR TURNO</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.actionButton, styles.actionDanger]}
            onPress={() => router.push('/fechar-dia')}
            activeOpacity={0.7}
          >
            <Ionicons name="stop-circle-outline" size={24} color={colors.text} style={styles.actionIcon} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextLight]}>FINALIZAR TURNO</Text>
          </TouchableOpacity>
        )}

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.warning }]}
            onPress={() => router.push('/abastecer')}
            activeOpacity={0.7}
          >
            <Ionicons name="color-fill" size={20} color={colors.textOnPrimary} style={styles.actionIconSmall} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextSmall]}>ABASTECER</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.accentBlue }]}
            onPress={() => router.push('/despesas')}
            activeOpacity={0.7}
          >
            <Ionicons name="wallet" size={20} color={colors.text} style={styles.actionIconSmall} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextSmall, styles.actionButtonTextLight]}>
              DESPESAS
            </Text>
          </TouchableOpacity>
        </View>
      </View>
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
    marginTop: 18,
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: {
    color: colors.text,
    fontSize: 28,
    fontWeight: 'bold',
  },
  subGreeting: {
    color: colors.textSecondary,
    fontSize: 16,
  },
  goalContainer: {
    marginTop: 10,
  },
  goalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  goalRowHours: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  goalText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: 'bold',
  },
  hoursSuggestion: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  progressBarBackground: {
    height: 8,
    backgroundColor: colors.inputBackground,
    borderRadius: 4,
    marginTop: 5,
  },
  progressBarFill: {
    height: 8,
    backgroundColor: colors.primary,
    borderRadius: 4,
  },
  mainContent: {
    flex: 1,
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  actionsContainer: {
    marginTop: 8,
    marginBottom: 8,
    gap: 15,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 15,
  },
  actionButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 5,
  },
  actionPrimary: {
    backgroundColor: colors.primary,
  },
  actionDanger: {
    backgroundColor: colors.danger,
  },
  actionIcon: {
    marginRight: 10,
  },
  actionIconSmall: {
    marginRight: 8,
  },
  secondaryButton: {
    flex: 1,
    padding: 15,
  },
  actionButtonText: {
    color: colors.textOnPrimary,
    fontSize: 18,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  actionButtonTextSmall: {
    fontSize: 16,
  },
  actionButtonTextLight: {
    color: colors.text,
  },
});