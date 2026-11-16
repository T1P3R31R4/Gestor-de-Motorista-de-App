import { colors } from '@/constants/AppColors';
import {
  deleteTrackingBlackout,
  getTrackingAutoEnabled,
  getTrackingBlackouts,
  insertTrackingBlackout,
  setTrackingAutoEnabled,
  toggleTrackingBlackout,
  TrackingBlackout,
} from '@/database/services';
import { syncGhostTrackingState } from '@/utils/backgroundTracking';
import { getActivityRecognitionDiagnostic } from '@/utils/activityRecognition';
import { formatTimeInput, isValidTime } from '@/utils/blackoutRules';
import { logger } from '@/utils/logger';
import { requestCascadingTrackingPermissions } from '@/utils/trackingPermissions';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const WEEK_DAYS = [
  { label: 'D', name: 'Dom', index: 0 },
  { label: 'S', name: 'Seg', index: 1 },
  { label: 'T', name: 'Ter', index: 2 },
  { label: 'Q', name: 'Qua', index: 3 },
  { label: 'Q', name: 'Qui', index: 4 },
  { label: 'S', name: 'Sex', index: 5 },
  { label: 'S', name: 'Sáb', index: 6 },
];

export default function ConfigRastreamentoScreen() {
  const insets = useSafeAreaInsets();
  const [trackingAuto, setTrackingAuto] = useState(false);
  const [activityMonitor, setActivityMonitor] = useState<ReturnType<typeof getActivityRecognitionDiagnostic> | null>(null);
  const [blackouts, setBlackouts] = useState<TrackingBlackout[]>([]);
  const [isAddingBlackout, setIsAddingBlackout] = useState(false);
  const [newStartTime, setNewStartTime] = useState('22:00');
  const [newEndTime, setNewEndTime] = useState('06:00');
  const [newDaysOfWeek, setNewDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;

      (async () => {
        try {
          const [trackingEnabled, blackoutsList] = await Promise.all([
            getTrackingAutoEnabled(),
            getTrackingBlackouts(),
          ]);
          if (cancelled) return;
          setTrackingAuto(trackingEnabled);
          setBlackouts(blackoutsList);
          setActivityMonitor(getActivityRecognitionDiagnostic());
        } catch (error) {
          logger.error({ context: 'ConfigRastreamento.load', message: 'Falha ao carregar configurações de rastreamento.', error });
          if (!cancelled) {
            Alert.alert('Erro', 'Não foi possível carregar as configurações de rastreamento.');
          }
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleToggleTrackingAuto = async (value: boolean) => {
    try {
      if (value) {
        const perms = await requestCascadingTrackingPermissions({
          requireBackground: true,
          showRationaleAlert: true,
        });

        if (!perms.foregroundGranted) {
          setTrackingAuto(false);
          return;
        }

        if (!perms.backgroundGranted) {
          Alert.alert(
            'Permissão em Segundo Plano Não Concedida',
            'Para que o rastreamento automático funcione com o celular bloqueado ou fora do app, selecione "Permitir o tempo todo" na permissão de localização. O rastreamento automático permanecerá desativado.'
          );
          setTrackingAuto(false);
          return;
        }
      }

      await setTrackingAutoEnabled(value);
      setTrackingAuto(value);
      await syncGhostTrackingState().catch(() => {});
      setActivityMonitor(getActivityRecognitionDiagnostic());

      if (value) {
        Alert.alert(
          'Rastreamento Automático Ativado 🛰️',
          'O aplicativo monitorará deslocamentos compatíveis com viagens em segundo plano, respeitando suas janelas de bloqueio configuradas.'
        );
      }
    } catch (error) {
      logger.error({ context: 'ConfigRastreamento.handleToggleTrackingAuto', message: 'Erro ao alterar rastreamento.', error });
      Alert.alert('Erro', 'Não foi possível alterar o status do rastreamento.');
    }
  };

  const handleToggleBlackout = async (id: number, enabled: boolean) => {
    try {
      await toggleTrackingBlackout(id, enabled);
      setBlackouts((prev) =>
        prev.map((b) => (b.id === id ? { ...b, enabled } : b))
      );
    } catch (error) {
      logger.error({ context: 'ConfigRastreamento.handleToggleBlackout', message: 'Erro ao alternar janela.', error });
      Alert.alert('Erro', 'Não foi possível atualizar a janela de bloqueio.');
    }
  };

  const handleDeleteBlackout = (id: number) => {
    Alert.alert(
      'Excluir Janela',
      'Deseja realmente remover esta janela de bloqueio?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTrackingBlackout(id);
              setBlackouts((prev) => prev.filter((b) => b.id !== id));
            } catch (error) {
              logger.error({ context: 'ConfigRastreamento.handleDeleteBlackout', message: 'Erro ao excluir janela.', error });
              Alert.alert('Erro', 'Não foi possível remover a janela de bloqueio.');
            }
          },
        },
      ]
    );
  };

  const toggleDaySelection = (dayIndex: number) => {
    setNewDaysOfWeek((prev) => {
      if (prev.includes(dayIndex)) {
        return prev.filter((d) => d !== dayIndex);
      } else {
        return [...prev, dayIndex].sort();
      }
    });
  };

  const handleSaveBlackout = async () => {
    if (!isValidTime(newStartTime) || !isValidTime(newEndTime)) {
      Alert.alert('Horário Inválido', 'Digite horários válidos no formato HH:mm (ex: 22:00 e 06:00).');
      return;
    }

    if (newDaysOfWeek.length === 0) {
      Alert.alert('Selecione os Dias', 'Selecione pelo menos um dia da semana para a janela de bloqueio.');
      return;
    }

    try {
      await insertTrackingBlackout({
        start_time: newStartTime.trim(),
        end_time: newEndTime.trim(),
        days_of_week: newDaysOfWeek,
        enabled: true,
      });

      const updated = await getTrackingBlackouts();
      setBlackouts(updated);
      setIsAddingBlackout(false);
      Alert.alert('Sucesso', 'Janela de bloqueio adicionada com sucesso! 🛡️');
    } catch (error) {
      logger.error({ context: 'ConfigRastreamento.handleSaveBlackout', message: 'Erro ao salvar janela.', error });
      Alert.alert('Erro', 'Não foi possível salvar a nova janela de bloqueio.');
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.contentContainer, { paddingBottom: Math.max(insets.bottom, 16) + 32 }]}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Rastreamento</Text>
        <Text style={styles.subtitle}>Rastreamento inteligente e privacidade</Text>
      </View>

      {/* Card Rastreamento Automático Master */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRowSpace}>
          <View style={styles.cardHeaderLeft}>
            <Ionicons name="navigate-circle-outline" size={24} color={colors.primary} />
            <Text style={styles.cardTitle}>Rastreamento Automático</Text>
          </View>
          <Switch
            value={trackingAuto}
            onValueChange={handleToggleTrackingAuto}
            trackColor={{ false: colors.switchTrack, true: colors.primary }}
            thumbColor={trackingAuto ? colors.textOnPrimary : colors.switchThumbOff}
          />
        </View>

        <Text style={styles.cardDesc}>
          Rastreamento inteligente em segundo plano ("fantasma"). Detecta quando você está se deslocando e registra percursos de forma contínua.
        </Text>

        <View style={[styles.statusBadge, trackingAuto ? styles.statusBadgeActive : styles.statusBadgeInactive]}>
          <Ionicons
            name={trackingAuto ? 'radio-outline' : 'pause-circle-outline'}
            size={18}
            color={trackingAuto ? colors.primary : colors.muted}
          />
          <Text style={[styles.statusBadgeText, { color: trackingAuto ? colors.primary : colors.muted }]}>
            {trackingAuto ? 'Rastreamento inteligente ATIVO' : 'Rastreamento automático PAUSADO'}
          </Text>
        </View>
        <Text style={[styles.cardDesc, { marginTop: 10, fontSize: 12 }]}>
          Reconhecimento veicular (Android): {activityMonitor?.registered
            ? 'monitorando transições'
            : activityMonitor?.available
              ? 'não ativo (GPS permanece disponível)'
              : 'módulo nativo indisponível nesta APK'}
        </Text>
        <Text style={[styles.cardDesc, { marginTop: 4, fontSize: 12 }]}>
          Eventos de movimento recentes: {activityMonitor?.events.length ?? 0}. Diagnóstico auxiliar, sem alterar o trajeto GPS.
        </Text>
      </View>

      {/* Card Janelas de Bloqueio (Blackouts) */}
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.accentGold} style={{ marginRight: 6 }} />
          <Text style={styles.cardTitle}>Janelas de Bloqueio</Text>
        </View>
        <Text style={styles.cardDesc}>
          Horários e dias onde o rastreamento é pausado para preservar sua privacidade (ex: uso pessoal).
        </Text>
        <TouchableOpacity
          style={[styles.newBlackoutButton, { alignSelf: 'flex-start', marginTop: 12, marginBottom: 12 }]}
          onPress={() => {
            setNewStartTime('22:00');
            setNewEndTime('06:00');
            setNewDaysOfWeek([0, 1, 2, 3, 4, 5, 6]);
            setIsAddingBlackout(true);
          }}
          activeOpacity={0.7}
          accessibilityLabel={blackouts.length === 0 ? 'Nova janela de bloqueio' : 'Adicionar janela de bloqueio'}
        >
          <Ionicons name="add" size={16} color={colors.textOnPrimary} />
          {blackouts.length === 0 && <Text style={styles.newBlackoutButtonText}>Nova Janela</Text>}
        </TouchableOpacity>

        {blackouts.length === 0 ? (
          <View style={styles.emptyBlackouts}>
            <Ionicons name="time-outline" size={28} color={colors.muted} />
            <Text style={styles.emptyBlackoutsText}>
              Nenhuma janela cadastrada. O app rastreará 24 horas por dia enquanto estiver ativado.
            </Text>
          </View>
        ) : (
          <View style={styles.blackoutsContainer}>
            {blackouts.map((b) => (
              <View key={b.id} style={styles.blackoutCard}>
                <View style={styles.blackoutCardTop}>
                  <View style={styles.blackoutTimeBadge}>
                    <Ionicons name="time-outline" size={15} color={colors.text} style={{ marginRight: 6 }} />
                    <Text style={styles.blackoutTimeText}>
                      {b.start_time} às {b.end_time}
                    </Text>
                  </View>
                  <View style={styles.blackoutCardActions}>
                    <Switch
                      value={b.enabled}
                      onValueChange={(val) => handleToggleBlackout(b.id, val)}
                      trackColor={{ false: colors.switchTrack, true: colors.primary }}
                      thumbColor={b.enabled ? colors.textOnPrimary : colors.switchThumbOff}
                    />
                    <TouchableOpacity
                      onPress={() => handleDeleteBlackout(b.id)}
                      style={styles.deleteButton}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Bolinhas dos dias da semana */}
                <View style={styles.bubblesRow}>
                  {WEEK_DAYS.map((day) => {
                    const isActive = b.days_of_week.includes(day.index);
                    return (
                      <View
                        key={day.index}
                        style={[
                          styles.bubbleIndicator,
                          isActive ? styles.bubbleIndicatorActive : styles.bubbleIndicatorInactive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.bubbleText,
                            isActive ? styles.bubbleTextActive : styles.bubbleTextInactive,
                          ]}
                        >
                          {day.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Modal Nova Janela de Bloqueio */}
      <Modal
        visible={isAddingBlackout}
        transparent
        animationType="fade"
        onRequestClose={() => setIsAddingBlackout(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="shield-outline" size={22} color={colors.accentGold} style={{ marginRight: 8 }} />
                <Text style={styles.modalTitle}>Nova Janela de Bloqueio</Text>
              </View>
              <TouchableOpacity onPress={() => setIsAddingBlackout(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalDescription}>
              Defina o período em que o rastreamento automático será pausado para preservar sua privacidade.
            </Text>

            <View style={styles.timeInputsRow}>
              <View style={styles.timeInputBox}>
                <Text style={styles.inputFieldLabel}>Hora Início</Text>
                <TextInput
                  style={styles.timeInputField}
                  value={newStartTime}
                  onChangeText={(val) => setNewStartTime(formatTimeInput(val))}
                  placeholder="22:00"
                  placeholderTextColor={colors.muted}
                  keyboardType="numeric"
                  maxLength={5}
                />
              </View>
              <View style={styles.timeInputBox}>
                <Text style={styles.inputFieldLabel}>Hora Fim</Text>
                <TextInput
                  style={styles.timeInputField}
                  value={newEndTime}
                  onChangeText={(val) => setNewEndTime(formatTimeInput(val))}
                  placeholder="06:00"
                  placeholderTextColor={colors.muted}
                  keyboardType="numeric"
                  maxLength={5}
                />
              </View>
            </View>

            <Text style={[styles.inputFieldLabel, { marginTop: 16, marginBottom: 8 }]}>
              Dias da Semana (toque nas bolinhas para marcar):
            </Text>
            <View style={styles.bubblesSelectorRow}>
              {WEEK_DAYS.map((day) => {
                const isSelected = newDaysOfWeek.includes(day.index);
                return (
                  <TouchableOpacity
                    key={day.index}
                    style={[
                      styles.daySelectorBubble,
                      isSelected && styles.daySelectorBubbleSelected,
                    ]}
                    onPress={() => toggleDaySelection(day.index)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.daySelectorBubbleText,
                        isSelected && styles.daySelectorBubbleTextSelected,
                      ]}
                    >
                      {day.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Presets rápidos */}
            <View style={styles.presetButtonsRow}>
              <TouchableOpacity
                style={styles.presetButton}
                onPress={() => setNewDaysOfWeek([0, 1, 2, 3, 4, 5, 6])}
              >
                <Text style={styles.presetButtonText}>Todos</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetButton}
                onPress={() => setNewDaysOfWeek([1, 2, 3, 4, 5])}
              >
                <Text style={styles.presetButtonText}>Seg a Sex</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetButton}
                onPress={() => setNewDaysOfWeek([0, 6])}
              >
                <Text style={styles.presetButtonText}>Finais de Semana</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setIsAddingBlackout(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleSaveBlackout}
              >
                <Text style={styles.modalConfirmBtnText}>Salvar Janela</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  contentContainer: {
    padding: 20,
  },
  header: {
    marginTop: 10,
    marginBottom: 24,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 4,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardHeaderRowSpace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  cardDesc: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: 14,
    lineHeight: 18,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginTop: 4,
  },
  statusBadgeActive: {
    backgroundColor: colors.primary + '1A',
    borderWidth: 1,
    borderColor: colors.primary + '4D',
  },
  statusBadgeInactive: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusBadgeText: {
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  blackoutHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  newBlackoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  newBlackoutButtonText: {
    color: colors.textOnPrimary,
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: 4,
  },
  emptyBlackouts: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 8,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  emptyBlackoutsText: {
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  blackoutsContainer: {
    gap: 10,
    marginTop: 4,
  },
  blackoutCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  blackoutCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  blackoutTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  blackoutTimeText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: 'bold',
  },
  blackoutCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteButton: {
    padding: 6,
    marginLeft: 4,
  },
  bubblesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  bubbleIndicator: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  bubbleIndicatorActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  bubbleIndicatorInactive: {
    backgroundColor: colors.background,
    borderColor: colors.border,
  },
  bubbleText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  bubbleTextActive: {
    color: colors.textOnPrimary,
  },
  bubbleTextInactive: {
    color: colors.muted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  modalDescription: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: 16,
    lineHeight: 18,
  },
  timeInputsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timeInputBox: {
    flex: 1,
  },
  inputFieldLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  timeInputField: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 8,
    padding: 12,
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubblesSelectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 4,
  },
  daySelectorBubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.border,
  },
  daySelectorBubbleSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  daySelectorBubbleText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: colors.textSecondary,
  },
  daySelectorBubbleTextSelected: {
    color: colors.textOnPrimary,
  },
  presetButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 8,
    marginTop: 12,
    marginBottom: 20,
  },
  presetButton: {
    backgroundColor: colors.surfaceElevated,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetButtonText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalCancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  modalCancelBtnText: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  modalConfirmBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  modalConfirmBtnText: {
    color: colors.textOnPrimary,
    fontSize: 15,
    fontWeight: 'bold',
  },
});
