import { colors } from '@/constants/AppColors';
import { getPendingShiftsCount } from '@/database/services';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import ClassifyPendingShiftModal from './ClassifyPendingShiftModal';

export interface PendingShiftsAlertProps {
  onUpdated?: () => void;
  style?: object;
}

export default function PendingShiftsAlert({ onUpdated, style }: PendingShiftsAlertProps) {
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const latestRead = useRef(0);
  const [modalVisible, setModalVisible] = useState(false);

  const checkPending = useCallback(async () => {
    const request = ++latestRead.current;
    try {
      const count = await getPendingShiftsCount();
      if (request !== latestRead.current) return;
      setReadFailed(false);
      setPendingCount(count);
    } catch (err) {
      if (request !== latestRead.current) return;
      setReadFailed(true);
      logger.error({ context: 'PendingShiftsAlert.checkPending', message: 'Erro ao verificar pendências', error: err });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void checkPending();
      const tapped = Notifications.addNotificationResponseReceivedListener((response) => {
        if (response.notification.request.content.data?.screen === 'pending-shifts') void checkPending();
      });
      return () => {
        latestRead.current++;
        tapped.remove();
      };
    }, [checkPending])
  );

  // O listener de foco não é suficiente quando a notificação chega com a
  // tela bloqueada. A volta ao primeiro plano sempre recarrega o SQLite.
  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener((notification) => {
      if (notification.request.content.data?.type === 'ghost_trip_pending') void checkPending();
    });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkPending();
    });
    return () => { subscription.remove(); received.remove(); };
  }, [checkPending]);

  // A notificação de viagem encerrada abre a revisão (não a viagem manual).
  useEffect(() => {
    if (pendingCount === null || pendingCount <= 0) return;
    void Notifications.getLastNotificationResponseAsync().then(async (response) => {
      if (response?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER &&
          response.notification.request.content.data?.type === 'ghost_trip_pending') {
        setModalVisible(true);
        await Notifications.clearLastNotificationResponseAsync().catch(() => {});
      }
    }).catch(() => {});
  }, [pendingCount]);

  const handleClassified = () => {
    checkPending();
    onUpdated?.();
  };

  if (!modalVisible && (pendingCount === null || pendingCount === 0 || readFailed)) {
    return (
      <View style={[styles.summary, style]}>
        <Text style={styles.summaryText}>
          {readFailed ? 'Não foi possível consultar as pendências.'
            : pendingCount === null ? 'Consultando pendências…' : 'Nenhum deslocamento pendente.'}
        </Text>
        {readFailed && (
          <TouchableOpacity accessibilityRole="button" onPress={() => void checkPending()}>
            <Text style={styles.retry}>Tentar novamente</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <>
      <TouchableOpacity
        style={[styles.container, style]}
        onPress={() => setModalVisible(true)}
        accessibilityRole="button"
        activeOpacity={0.85}
      >
        <View style={styles.iconContainer}>
          <Ionicons name="alert-circle" size={26} color="#FBC531" />
        </View>

        <View style={styles.content}>
          <Text style={styles.title}>
            {pendingCount} {pendingCount === 1 ? 'deslocamento pendente' : 'deslocamentos pendentes'}
          </Text>
          <Text style={styles.subtitle}>
            Toque para conferir a rota e vincular ao veículo.
          </Text>
        </View>

        <View style={styles.actionBadge}>
          <Text style={styles.actionText}>Classificar</Text>
          <Ionicons name="chevron-forward" size={16} color="#FBC531" />
        </View>
      </TouchableOpacity>

      <ClassifyPendingShiftModal
        visible={modalVisible}
        onClose={() => {
          setModalVisible(false);
          checkPending();
        }}
        onClassified={handleClassified}
      />
    </>
  );
}

const styles = StyleSheet.create({
  summary: {
    marginVertical: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  summaryText: { color: colors.textSecondary, fontSize: 14 },
  retry: { color: colors.primary, paddingVertical: 8 },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(251, 197, 49, 0.12)',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FBC531',
    padding: 14,
    marginVertical: 10,
  },
  iconContainer: {
    marginRight: 12,
  },
  content: {
    flex: 1,
  },
  title: {
    color: '#FBC531',
    fontSize: 14,
    fontWeight: 'bold',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  actionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(251, 197, 49, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 8,
  },
  actionText: {
    color: '#FBC531',
    fontSize: 12,
    fontWeight: 'bold',
    marginRight: 2,
  },
});
