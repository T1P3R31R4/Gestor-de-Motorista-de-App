import { colors } from '@/constants/AppColors';
import {
  previewTripRetention, purgeTripLocationData, getTripRetentionPreferences,
  saveTripRetentionPreferences, type TripRetentionPreview,
} from '@/database/tripRetention';
import {
  DEFAULT_TRIP_RETENTION_PREFERENCES, RAW_RETENTION_OPTIONS_DAYS, ROUTE_RETENTION_OPTIONS_MONTHS,
  type TripRetentionPreferences,
} from '@/utils/tripRetentionRules';
import { canPurgeTripLocation, formatRetentionCount } from '@/utils/tripRetentionPresentation';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** E6.2: consulta e limpeza estritamente manuais; sem tarefas automáticas. */
export default function ConfigPrivacidadeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [preview, setPreview] = useState<TripRetentionPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [purging, setPurging] = useState(false);
  const [error, setError] = useState(false);
  const [preferences, setPreferences] = useState<TripRetentionPreferences>(DEFAULT_TRIP_RETENTION_PREFERENCES);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [currentPreview, currentPreferences] = await Promise.all([
        previewTripRetention(), getTripRetentionPreferences(),
      ]);
      setPreview(currentPreview);
      setPreferences(currentPreferences);
      setError(false);
    } catch (cause) {
      setError(true);
      setPreview(null);
      logger.error({ context: 'ConfigPrivacidade.refresh', message: 'Não foi possível consultar retenção GPS.', error: cause });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const mayPurge = canPurgeTripLocation(preview, loading || purging || saving || error);

  const changePreferences = async (next: TripRetentionPreferences) => {
    if (saving || purging || loading) return;
    setSaving(true);
    try {
      await saveTripRetentionPreferences(next);
      setPreferences(next);
      Alert.alert('Preferência salva', 'O novo prazo valerá apenas para deslocamentos classificados daqui para frente. Os prazos já registrados não serão alterados.');
    } catch (cause) {
      logger.error({ context: 'ConfigPrivacidade.changePreferences', message: 'Falha ao salvar prazo.', error: cause });
      Alert.alert('Erro', 'Não foi possível salvar sua preferência de retenção.');
    } finally {
      setSaving(false);
    }
  };

  const confirmedPurge = async () => {
    if (!mayPurge || purging) return;
    setPurging(true);
    try {
      const result = await purgeTripLocationData({ userConfirmed: true, limit: 50 });
      await refresh();
      Alert.alert('Limpeza concluída', `Dados brutos tratados: ${result.rawPurged}. Trajetos removidos: ${result.routesPurged}.\n\nO histórico resumido e as informações financeiras foram preservados. Se ainda houver itens vencidos, repita a operação.`);
    } catch (cause) {
      logger.error({ context: 'ConfigPrivacidade.confirmedPurge', message: 'Falha na limpeza GPS.', error: cause });
      Alert.alert('Erro', cause instanceof Error ? cause.message : 'Não foi possível concluir a limpeza.');
    } finally {
      setPurging(false);
    }
  };

  const askToPurge = () => {
    if (!mayPurge) return;
    Alert.alert('Revisar limpeza GPS',
      `Dados brutos vencidos: ${preview?.rawDue ?? 0}\nTrajetos vencidos: ${preview?.routeDue ?? 0}\n\nA limpeza remove informações de localização permanentemente. Exporte um backup V7 para outro dispositivo ou nuvem antes de prosseguir.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Continuar', onPress: () => Alert.alert('Confirmação final',
          'Você já salvou um backup V7 fora deste celular e deseja apagar permanentemente SOMENTE os dados GPS vencidos?', [
            { text: 'Não, cancelar', style: 'cancel' },
            { text: 'Sim, limpar vencidos', style: 'destructive', onPress: () => { void confirmedPurge(); } },
          ]) },
      ]);
  };

  return (
    <ScrollView style={styles.background} contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 32 }}>
      <Text style={styles.title}>Privacidade e histórico</Text>
      <Text style={styles.subtitle}>Controle dos dados de localização dos deslocamentos.</Text>

      <View style={styles.card}>
        <View style={styles.heading}>
          <Ionicons name="shield-checkmark-outline" size={22} color={colors.primary} />
          <Text style={styles.cardTitle}>Política de retenção</Text>
        </View>
        <Text style={styles.label}>Dados GPS brutos</Text>
        <Text style={styles.value}>{preferences.rawDays} dias após a classificação</Text>
        <View style={styles.choices}>{RAW_RETENTION_OPTIONS_DAYS.map((days) => (
          <TouchableOpacity key={days} disabled={saving || loading || purging || error}
            style={[styles.choice, preferences.rawDays === days && styles.choiceSelected]}
            onPress={() => { void changePreferences({ ...preferences, rawDays: days }); }}>
            <Text style={[styles.choiceText, preferences.rawDays === days && styles.choiceTextSelected]}>{days} dias</Text>
          </TouchableOpacity>
        ))}</View>
        <Text style={styles.desc}>Velocidade, precisão e metadados podem ser descartados, preservando o desenho simplificado do mapa.</Text>
        <View style={styles.divider} />
        <Text style={styles.label}>Trajeto no mapa</Text>
        <Text style={styles.value}>{preferences.routeMonths} meses após a classificação</Text>
        <View style={styles.choices}>{ROUTE_RETENTION_OPTIONS_MONTHS.map((months) => (
          <TouchableOpacity key={months} disabled={saving || loading || purging || error}
            style={[styles.choice, preferences.routeMonths === months && styles.choiceSelected]}
            onPress={() => { void changePreferences({ ...preferences, routeMonths: months }); }}>
            <Text style={[styles.choiceText, preferences.routeMonths === months && styles.choiceTextSelected]}>{months} meses</Text>
          </TouchableOpacity>
        ))}</View>
        <Text style={styles.desc}>Depois desse prazo, as coordenadas podem ser apagadas sem excluir data, distância, veículo, hodômetros ou vínculos financeiros.</Text>
        <View style={styles.divider} />
        <Text style={styles.desc}>Registros antigos sem data de classificação confiável começam a contar os prazos a partir da migração E6.1. Viagens pendentes e na lixeira ficam fora da limpeza.</Text>
        <Text style={styles.note}>Prazos configuráveis para novas classificações; os registros antigos mantêm suas datas de vencimento. Limpeza automática desativada.</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.heading}>
          <Ionicons name="layers-outline" size={22} color={colors.accentBlue} />
          <Text style={styles.cardTitle}>Prévia dos dados GPS</Text>
        </View>
        {loading ? <ActivityIndicator color={colors.primary} /> : error ? (
          <Text style={styles.failure}>Falha ao consultar o banco. A limpeza permanece bloqueada.</Text>
        ) : <>
          <View style={styles.metric}><Text style={styles.label}>Viagens monitoradas</Text><Text style={styles.number}>{formatRetentionCount(preview?.archivedTrips)}</Text></View>
          <View style={styles.metric}><Text style={styles.label}>Dados brutos vencidos</Text><Text style={styles.number}>{formatRetentionCount(preview?.rawDue)}</Text></View>
          <View style={styles.metric}><Text style={styles.label}>Trajetos vencidos</Text><Text style={styles.number}>{formatRetentionCount(preview?.routeDue)}</Text></View>
          <View style={styles.metric}><Text style={styles.label}>Classificados nesta política</Text><Text style={styles.number}>{formatRetentionCount(preview?.eligibleAfterClassification)}</Text></View>
        </>}
        <TouchableOpacity style={styles.button} onPress={() => { void refresh(); }} disabled={loading || purging}>
          <Ionicons name="refresh-outline" size={19} color={colors.primary} />
          <Text style={styles.buttonText}>Atualizar prévia</Text>
        </TouchableOpacity>
        <Text style={styles.desc}>Consultar a prévia não altera ou remove nenhum registro.</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.heading}>
          <Ionicons name="cloud-upload-outline" size={22} color={colors.warning} />
          <Text style={styles.cardTitle}>Proteção por backup</Text>
        </View>
        <Text style={styles.desc}>Antes de qualquer limpeza, exporte e salve um backup V7 fora do celular. Backups externos existentes não são apagados pela política de retenção.</Text>
        <TouchableOpacity style={styles.button} onPress={() => router.push('/(drawer)/config-dados')} disabled={purging}>
          <Ionicons name="cloud-outline" size={19} color={colors.primary} />
          <Text style={styles.buttonText}>Abrir Backup e Dados</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.heading}>
          <Ionicons name="trash-outline" size={22} color={colors.danger} />
          <Text style={styles.cardTitle}>Limpeza manual</Text>
        </View>
        <Text style={styles.desc}>Esta operação nunca é automática. Exige duas confirmações, trata no máximo 50 deslocamentos por execução e afeta somente localização cujo prazo venceu.</Text>
        <TouchableOpacity
          style={[styles.button, { borderColor: colors.danger }, !mayPurge && styles.disabled]}
          onPress={askToPurge} disabled={!mayPurge}>
          {purging ? <ActivityIndicator color={colors.danger} /> : <Ionicons name="trash-bin-outline" size={19} color={colors.danger} />}
          <Text style={[styles.buttonText, { color: colors.danger }]}>Limpar somente dados vencidos</Text>
        </TouchableOpacity>
        {!mayPurge && !error && !loading && !purging && <Text style={styles.note}>Nenhum dado GPS vencido para limpar.</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: colors.background },
  title: { fontSize: 26, color: colors.text, fontWeight: 'bold', marginTop: 10 },
  subtitle: { color: colors.textSecondary, fontSize: 14, marginTop: 4, marginBottom: 24 },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 18, borderColor: colors.borderLight, borderWidth: 1, marginBottom: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 15 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: 'bold', flexShrink: 1 },
  label: { color: colors.textSecondary, fontSize: 13, flexShrink: 1, flex: 1 },
  value: { color: colors.text, fontSize: 16, fontWeight: '600', marginTop: 4, marginBottom: 7 },
  desc: { color: colors.textSecondary, fontSize: 12, lineHeight: 19, marginTop: 7, marginBottom: 12 },
  note: { color: colors.warning, fontSize: 12, lineHeight: 19, marginTop: 6 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.borderLight, marginVertical: 13 },
  choices: { flexDirection: 'row', gap: 8, marginTop: 5, marginBottom: 10, flexWrap: 'wrap' },
  choice: { borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8 },
  choiceSelected: { borderColor: colors.primary, backgroundColor: colors.primary + '16' },
  choiceText: { color: colors.textSecondary, fontSize: 13 },
  choiceTextSelected: { color: colors.primary, fontWeight: 'bold' },
  metric: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 8 },
  number: { color: colors.text, fontSize: 19, fontWeight: 'bold' },
  button: { borderWidth: 1, borderColor: colors.primary, borderRadius: 9, padding: 12, flexDirection: 'row', gap: 9, justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  buttonText: { color: colors.primary, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  disabled: { opacity: 0.35 },
  failure: { color: colors.danger, fontSize: 13, lineHeight: 19, marginBottom: 12 },
});
