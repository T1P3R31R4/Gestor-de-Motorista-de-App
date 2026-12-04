import DashboardCard from '@/components/DashboardCard';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

export default function TendenciasScreen() {
  const insets = useSafeAreaInsets();
  const { dados } = useData();

  const diasSemBackup = dados.backupLastExportedAt
    ? Math.floor((Date.now() - new Date(dados.backupLastExportedAt).getTime()) / 86400000)
    : 999;

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}>
      <View style={styles.grid}>
        <DashboardCard
          title="Media Lucro/Hora (Mes)"
          value={dados.mediaLucroHoraMes.toFixed(2)}
          unit="R$"
          alertColor={dados.mediaLucroHoraMes >= 0 ? colors.primary : colors.danger}
        />
        <DashboardCard
          title="Media Receita/Hora (Mes)"
          value={dados.mediaReceitaHoraMes.toFixed(2)}
          unit="R$"
          alertColor={colors.primary}
        />
        <DashboardCard
          title="Media Custo/Hora (Mes)"
          value={dados.mediaCustoHoraMes.toFixed(2)}
          unit="R$"
          alertColor={dados.mediaCustoHoraMes <= dados.mediaReceitaHoraMes ? colors.warning : colors.danger}
        />
        <DashboardCard title="Horas Trabalhadas (Mes)" value={dados.horasTrabalhadasMes} unit="" />
      </View>

      <View style={styles.box}>
        <Text style={styles.boxTitle}>Reservas Inteligentes</Text>
        <Text style={styles.boxText}>Custos fixos: guarde R$ {dados.reservaCustosFixosDia.toFixed(2)} por dia.</Text>
        <Text style={styles.boxText}>MEI (DAS): separar R$ {dados.meiDasEstimadoMes.toFixed(2)} neste mes.</Text>
        <Text style={styles.boxText}>Projecao mensal para custos fixos: R$ {(dados.reservaCustosFixosDia * 30).toFixed(2)}.</Text>
        {diasSemBackup >= 15 && (
          <Text style={[styles.boxText, { color: colors.warning }]}>Voce nao faz backup ha {diasSemBackup} dias. Exporte em Configuracoes.</Text>
        )}
      </View>

      {dados.energyCostKm === null ? <View style={styles.box}>
        <Text style={styles.boxText}>Custo de energia por km indisponível para comparar turnos.</Text>
      </View> : <>
      <View style={styles.box}>
        <Text style={styles.boxTitle}>Turno Dia x Noite</Text>
        <Text style={styles.boxText}>Melhor em receita/h: {dados.comparativoTurnos.melhorTurnoReceitaHora}</Text>
        <Text style={styles.boxText}>Melhor em lucro/h: {dados.comparativoTurnos.melhorTurnoLucroHora}</Text>
        <Text style={styles.boxText}>Dia: R$ {dados.comparativoTurnos.dia.receitaHora.toFixed(2)}/h receita | R$ {dados.comparativoTurnos.dia.custoHora.toFixed(2)}/h custo | R$ {dados.comparativoTurnos.dia.lucroHora.toFixed(2)}/h lucro</Text>
        <Text style={styles.boxText}>Noite: R$ {dados.comparativoTurnos.noite.receitaHora.toFixed(2)}/h receita | R$ {dados.comparativoTurnos.noite.custoHora.toFixed(2)}/h custo | R$ {dados.comparativoTurnos.noite.lucroHora.toFixed(2)}/h lucro</Text>
        <Text style={styles.boxText}>{dados.comparativoTurnos.insight}</Text>
      </View>

      <View style={styles.box}>
        <Text style={styles.boxTitle}>Janela Recomendada (30 dias)</Text>
        <Text style={styles.boxText}>Melhor horario: {dados.recomendacaoHorario30Dias.janela}</Text>
        <Text style={styles.boxText}>Amostra: {dados.recomendacaoHorario30Dias.turnos} turnos | {dados.recomendacaoHorario30Dias.horas.toFixed(1)}h</Text>
        <Text style={styles.boxText}>Receita/h: R$ {dados.recomendacaoHorario30Dias.receitaHora.toFixed(2)} | Custo/h: R$ {dados.recomendacaoHorario30Dias.custoHora.toFixed(2)} | Lucro/h: R$ {dados.recomendacaoHorario30Dias.lucroHora.toFixed(2)}</Text>
        <Text style={styles.boxText}>Ganho vs media: {dados.recomendacaoHorario30Dias.ganhoVsMedia >= 0 ? '+' : ''}R$ {dados.recomendacaoHorario30Dias.ganhoVsMedia.toFixed(2)}/h</Text>
        <Text style={styles.boxText}>{dados.recomendacaoHorario30Dias.insight}</Text>
      </View>
      </>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 20,
  },
  content: {
    paddingTop: 16,
    paddingBottom: 24,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  box: {
    marginTop: 8,
    marginBottom: 8,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 14,
    gap: 6,
  },
  boxTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: 'bold',
  },
  boxText: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
});
