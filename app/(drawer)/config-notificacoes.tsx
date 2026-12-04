import { colors } from '@/constants/AppColors';
import { TripReminderTimePicker } from '@/components/TripReminderTimePicker';
import { getPendingShiftsCount } from '@/database/services';
import { getTripReminderPreferences, saveTripReminderPreferences } from '@/database/tripReminderPreferences';
import { logger } from '@/utils/logger';
import { requestTripReminderNotificationPermission, synchronizeTripDailyReminder } from '@/utils/tripReminderScheduler';
import {
  DEFAULT_TRIP_REMINDER_PREFERENCES, isValidTripReminderPreferences,
  type TripReminderPreferences,
} from '@/utils/tripReminderPreferences';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, Text,
  TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ConfigNotificacoesScreen() {
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState<TripReminderPreferences>({ ...DEFAULT_TRIP_REMINDER_PREFERENCES });
  const [pending, setPending] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showTimePicker, setShowTimePicker] = useState(false);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [saved, count] = await Promise.all([getTripReminderPreferences(), getPendingShiftsCount()]);
        if (cancelled) return;
        setPrefs(saved);
        setPending(count);
      } catch (error) {
        logger.warn({ context: 'ConfigNotificacoes.load', message: 'Falha ao ler preferencias ou pendencias.', error });
        if (!cancelled) Alert.alert('Erro', 'Não foi possível consultar os lembretes.');
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []));

  const save = async () => {
    if (busy || loading) return;
    if (!isValidTripReminderPreferences(prefs)) {
      Alert.alert('Horário inválido', 'Selecione um horário válido para o lembrete.');
      return;
    }
    setBusy(true);
    try {
      if (prefs.dailyReminderEnabled) {
        const granted = await requestTripReminderNotificationPermission();
        if (!granted) {
          Alert.alert('Notificações bloqueadas', 'Para habilitar o lembrete diário, conceda permissão de notificação nas configurações do Android.');
          return;
        }
      }
      await saveTripReminderPreferences(prefs);
      const scheduled = await synchronizeTripDailyReminder();
      Alert.alert('Preferências salvas', prefs.dailyReminderEnabled && !scheduled
        ? 'As preferências foram salvas, mas não foi possível habilitar o lembrete neste dispositivo.'
        : 'Suas escolhas foram registradas. As viagens já pendentes permanecem no histórico.');
    } catch (error) {
      logger.error({ context: 'ConfigNotificacoes.save', message: 'Falha ao salvar preferencias de avisos.', error });
      Alert.alert('Erro', 'Não foi possível concluir a configuração. Verifique as permissões.');
    } finally { setBusy(false); }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 32 }}>
      <Text style={styles.title}>Notificações e pendências</Text>
      <Text style={styles.description}>Controle avisos de deslocamentos sem alterar a detecção de viagens.</Text>

      <View style={styles.card}>
        <View style={styles.header}><Ionicons name="car-outline" size={22} color={colors.primary} /><Text style={styles.cardTitle}>Ao finalizar uma viagem automática</Text></View>
        <Text style={styles.description}>O deslocamento sempre é salvo como pendente de classificação. Escolha apenas como quer ser avisado.</Text>
        {([
          { value: 'notify', label: 'Exibir notificação individual' },
          { value: 'silent', label: 'Salvar silenciosamente como pendente' },
        ] as const).map((mode) => (
          <TouchableOpacity key={mode.value} style={[styles.choice, prefs.pendingNoticeMode === mode.value && styles.chosen]}
            onPress={() => setPrefs((old) => ({ ...old, pendingNoticeMode: mode.value }))} disabled={busy || loading}>
            <Ionicons name={prefs.pendingNoticeMode === mode.value ? 'radio-button-on-outline' : 'radio-button-off-outline'} color={colors.primary} size={20}/>
            <Text style={styles.choiceText}>{mode.label}</Text>
          </TouchableOpacity>
        ))}
        <Text style={styles.note}>A opção silenciosa afeta somente a notificação de finalização. Avisos de detecção, rastreamento em andamento e serviço Android permanecem inalterados.</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.header}><Ionicons name="time-outline" size={22} color={colors.accentBlue} /><Text style={styles.cardTitle}>Lembrete diário</Text></View>
        <View style={styles.switchRow}>
          <Text style={styles.choiceText}>Lembrar de revisar pendências</Text>
          <Switch value={prefs.dailyReminderEnabled} disabled={busy || loading}
            onValueChange={(v) => setPrefs((old) => ({ ...old, dailyReminderEnabled: v }))}/>
        </View>
        <Text style={styles.description}>Horário local</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Selecionar horário do lembrete, atual ${prefs.dailyTime}`}
          style={styles.timeButton}
          disabled={busy || loading}
          onPress={() => setShowTimePicker(true)}
        >
          <Ionicons name="time-outline" size={21} color={colors.primary}/>
          <Text style={styles.timeValue}>{prefs.dailyTime}</Text>
          <Text style={styles.timeHint}>Alterar horário</Text>
          <Ionicons name="chevron-down" size={19} color={colors.textSecondary}/>
        </TouchableOpacity>
        <Text style={styles.note}>Toque no horário para escolher horas e minutos. Depois, salve suas preferências.</Text>
        <Text style={styles.note}>Esse é um lembrete local genérico, não um contador em tempo real: o Android não consulta o banco às 21h quando o aplicativo está fechado. O envio depende das permissões e do sistema.</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.header}><Ionicons name="albums-outline" size={22} color={colors.accentGold}/><Text style={styles.cardTitle}>Pendências agora</Text></View>
        <Text style={styles.pending}>{pending === null ? '—' : String(pending)} deslocamento(s)</Text>
        <Text style={styles.description}>Contagem consultada ao abrir esta tela. Os registros não serão excluídos nem classificados por este ajuste.</Text>
      </View>

      <TripReminderTimePicker
        visible={showTimePicker}
        value={prefs.dailyTime}
        onCancel={() => setShowTimePicker(false)}
        onConfirm={(dailyTime) => {
          setPrefs((old) => ({ ...old, dailyTime }));
          setShowTimePicker(false);
        }}
      />

      <TouchableOpacity style={[styles.save, (loading || busy) && styles.disabled]} disabled={loading || busy} onPress={() => { void save(); }}>
        {busy ? <ActivityIndicator color={colors.textOnPrimary}/> : <Text style={styles.saveText}>SALVAR PREFERÊNCIAS</Text>}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  title: { fontSize: 25, fontWeight: 'bold', color: colors.text, marginTop: 10 },
  description: { fontSize: 13, color: colors.textSecondary, marginTop: 9, lineHeight: 19 },
  card: { backgroundColor: colors.surface, padding: 16, borderWidth: 1, borderColor: colors.borderLight, borderRadius: 12, marginTop: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 8 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.text, flex: 1 },
  choice: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingVertical: 12, paddingHorizontal: 10, flexDirection: 'row', gap: 9, alignItems: 'center', marginTop: 12 },
  chosen: { borderColor: colors.primary, backgroundColor: colors.primary + '12' },
  choiceText: { fontSize: 14, color: colors.text, flex: 1 },
  note: { color: colors.mutedLight, fontSize: 12, lineHeight: 18, marginTop: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, gap: 16 },
  timeButton: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 13, marginTop: 9, backgroundColor: colors.inputBackground },
  timeValue: { color: colors.text, fontWeight: 'bold', fontSize: 18 },
  timeHint: { color: colors.textSecondary, fontSize: 12, marginLeft: 'auto' },
  pending: { color: colors.primary, fontSize: 25, fontWeight: 'bold', marginTop: 6 },
  save: { backgroundColor: colors.primary, borderRadius: 10, alignItems: 'center', padding: 16, marginTop: 22 },
  disabled: { opacity: 0.5 },
  saveText: { color: colors.textOnPrimary, fontWeight: 'bold' },
});
