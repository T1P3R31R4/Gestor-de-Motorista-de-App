import DashboardCard from '@/components/DashboardCard';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { getAllSettings } from '@/database/services';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function HomeScreen() {
  const router = useRouter();
  const { dados, getCustoPorKm, turnoAbertoId } = useData();
  const [nomeMotorista, setNomeMotorista] = useState<string>('');

  useFocusEffect(
    useCallback(() => {
      getAllSettings().then((s) => setNomeMotorista(s['driver_name'] || ''));
    }, [])
  );

  const custoKm = getCustoPorKm ? getCustoPorKm() : "0.00";

  const progressoMeta = dados.metaMensal > 0 ? (dados.faturamento / dados.metaMensal) : 0;
  const porcentagemMeta = Math.min(100, Math.round(progressoMeta * 100));

  const getCorCusto = () => {
    const valor = parseFloat(custoKm);
    if (valor > 1.00) return colors.danger;
    if (valor > 0.70) return colors.warning;
    return colors.primary;
  };

  const corLucroOp = dados.lucroOperacional >= 0 ? colors.primary : colors.danger;
  const diasSemBackup = dados.backupLastExportedAt
    ? Math.floor((Date.now() - new Date(dados.backupLastExportedAt).getTime()) / 86400000)
    : 999;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />

      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>
              {nomeMotorista ? `Olá, ${nomeMotorista}` : 'Uber Lucrativo'}
            </Text>
            <Text style={styles.subGreeting}>Visão Geral do Negócio</Text>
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
        </View>
      </View>

      {dados ? (
        <View style={styles.grid}>
          <DashboardCard
            title="Caixa Atual (Mão)"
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

          <DashboardCard
            title="Horas Trabalhadas (Hoje)"
            value={dados.horasTrabalhadasHoje}
            unit=""
          />
          <DashboardCard
            title="Media Lucro/Hora (Mes)"
            value={dados.mediaLucroHoraMes.toFixed(2)}
            unit="R$"
            alertColor={dados.mediaLucroHoraMes >= 0 ? colors.primary : colors.danger}
          />
        </View>
      ) : (
        <Text style={styles.loadingText}>Carregando dados...</Text>
      )}

      <View style={styles.insightsBox}>
        <Text style={styles.insightsTitle}>Reservas Inteligentes</Text>
        <Text style={styles.insightText}>Custos fixos: guarde R$ {dados.reservaCustosFixosDia.toFixed(2)} por dia.</Text>
        <Text style={styles.insightText}>MEI (DAS): separar R$ {dados.meiDasEstimadoMes.toFixed(2)} neste mes.</Text>
        {diasSemBackup >= 15 && (
          <Text style={[styles.insightText, { color: colors.warning }]}>Voce nao faz backup ha {diasSemBackup} dias. Exporte em Configuracoes.</Text>
        )}
      </View>

      <View style={styles.insightsBox}>
        <Text style={styles.insightsTitle}>Turno Dia x Noite</Text>
        <Text style={styles.insightText}>Melhor em receita/h: {dados.comparativoTurnos.melhorTurnoReceitaHora}</Text>
        <Text style={styles.insightText}>Melhor em lucro/h: {dados.comparativoTurnos.melhorTurnoLucroHora}</Text>
        <Text style={styles.insightText}>Dia: R$ {dados.comparativoTurnos.dia.receitaHora.toFixed(2)}/h receita | R$ {dados.comparativoTurnos.dia.custoHora.toFixed(2)}/h custo | R$ {dados.comparativoTurnos.dia.lucroHora.toFixed(2)}/h lucro</Text>
        <Text style={styles.insightText}>Noite: R$ {dados.comparativoTurnos.noite.receitaHora.toFixed(2)}/h receita | R$ {dados.comparativoTurnos.noite.custoHora.toFixed(2)}/h custo | R$ {dados.comparativoTurnos.noite.lucroHora.toFixed(2)}/h lucro</Text>
        <Text style={styles.insightText}>{dados.comparativoTurnos.insight}</Text>
      </View>

      <View style={styles.insightsBox}>
        <Text style={styles.insightsTitle}>Janela Recomendada (30 dias)</Text>
        <Text style={styles.insightText}>Melhor horario: {dados.recomendacaoHorario30Dias.janela}</Text>
        <Text style={styles.insightText}>Amostra: {dados.recomendacaoHorario30Dias.turnos} turnos | {dados.recomendacaoHorario30Dias.horas.toFixed(1)}h</Text>
        <Text style={styles.insightText}>Receita/h: R$ {dados.recomendacaoHorario30Dias.receitaHora.toFixed(2)} | Custo/h: R$ {dados.recomendacaoHorario30Dias.custoHora.toFixed(2)} | Lucro/h: R$ {dados.recomendacaoHorario30Dias.lucroHora.toFixed(2)}</Text>
        <Text style={styles.insightText}>Ganho vs media: {dados.recomendacaoHorario30Dias.ganhoVsMedia >= 0 ? '+' : ''}R$ {dados.recomendacaoHorario30Dias.ganhoVsMedia.toFixed(2)}/h</Text>
        <Text style={styles.insightText}>{dados.recomendacaoHorario30Dias.insight}</Text>
      </View>

      <View style={styles.actionsContainer}>
        {!turnoAbertoId ? (
          <TouchableOpacity style={[styles.actionButton, styles.actionPrimary]} onPress={() => router.push('/iniciar-dia')} activeOpacity={0.7}>
            <Ionicons name="car-sport" size={24} color={colors.textOnPrimary} style={styles.actionIcon} />
            <Text style={styles.actionButtonText}>INICIAR TURNO</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.actionButton, styles.actionDanger]} onPress={() => router.push('/fechar-dia')} activeOpacity={0.7}>
            <Ionicons name="stop-circle-outline" size={24} color={colors.text} style={styles.actionIcon} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextLight]}>FINALIZAR TURNO</Text>
          </TouchableOpacity>
        )}

        <View style={styles.actionsRow}>
          <TouchableOpacity style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.warning }]} onPress={() => router.push('/abastecer')} activeOpacity={0.7}>
            <Ionicons name="color-fill" size={20} color={colors.textOnPrimary} style={styles.actionIconSmall} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextSmall]}>ABASTECER</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.accentBlue }]} onPress={() => router.push('/despesas')} activeOpacity={0.7}>
            <Ionicons name="wallet" size={20} color={colors.text} style={styles.actionIconSmall} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextSmall, styles.actionButtonTextLight]}>DESPESAS</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 20,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  header: {
    marginTop: 40,
    marginBottom: 20,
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
    marginTop: 15,
  },
  goalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  goalText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: 'bold',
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  actionsContainer: {
    marginTop: 20,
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
  loadingText: {
    color: colors.text,
  },
  insightsBox: {
    marginTop: 6,
    marginBottom: 6,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 14,
    gap: 6,
  },
  insightsTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: 'bold',
  },
  insightText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
});