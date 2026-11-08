import { colors } from '@/constants/AppColors';
import { getPendingShiftsCount } from '@/database/services';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import ClassifyPendingShiftModal from './ClassifyPendingShiftModal';

export interface PendingShiftsAlertProps {
  onUpdated?: () => void;
  style?: object;
}

export default function PendingShiftsAlert({ onUpdated, style }: PendingShiftsAlertProps) {
  const [pendingCount, setPendingCount] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);

  const checkPending = useCallback(async () => {
    try {
      const count = await getPendingShiftsCount();
      setPendingCount(count);
    } catch (err) {
      logger.error({ context: 'PendingShiftsAlert.checkPending', message: 'Erro ao verificar pendências', error: err });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      checkPending();
    }, [checkPending])
  );

  const handleClassified = () => {
    checkPending();
    onUpdated?.();
  };

  if (pendingCount <= 0) {
    return null;
  }

  return (
    <>
      <TouchableOpacity
        style={[styles.container, style]}
        onPress={() => setModalVisible(true)}
        activeOpacity={0.85}
      >
        <View style={styles.iconContainer}>
          <Ionicons name="alert-circle" size={26} color="#FBC531" />
        </View>

        <View style={styles.content}>
          <Text style={styles.title}>
            🚨 {pendingCount} {pendingCount === 1 ? 'deslocamento pendente' : 'deslocamentos pendentes'}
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
