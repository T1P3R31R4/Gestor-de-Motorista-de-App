import { colors } from '@/constants/AppColors';
import { isValidDailyReminderTime, parseDailyReminderHourMinute } from '@/utils/tripReminderPreferences';
import React, { useEffect, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const ROW_HEIGHT = 44;
const HOURS = Array.from({ length: 24 }, (_, value) => value);
const MINUTES = Array.from({ length: 60 }, (_, value) => value);

const pad = (value: number) => String(value).padStart(2, '0');

interface TripReminderTimePickerProps {
  visible: boolean;
  value: string;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}

/** Selecionador 24 h em React Native: não introduz dependência ou permissão nativa. */
export function TripReminderTimePicker({ visible, value, onCancel, onConfirm }: TripReminderTimePickerProps) {
  const [hour, setHour] = useState(21);
  const [minute, setMinute] = useState(0);
  const initialTime = parseDailyReminderHourMinute(isValidDailyReminderTime(value) ? value : '21:00');

  useEffect(() => {
    if (!visible) return;
    const selected = parseDailyReminderHourMinute(isValidDailyReminderTime(value) ? value : '21:00');
    setHour(selected.hour);
    setMinute(selected.minute);
  }, [visible, value]);

  const renderNumber = (number: number, selected: boolean, onSelect: (value: number) => void) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={pad(number)}
      accessibilityState={{ selected }}
      onPress={() => onSelect(number)}
      style={[styles.number, selected && styles.selectedNumber]}
    >
      <Text style={[styles.numberText, selected && styles.selectedNumberText]}>{pad(number)}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      {visible && (
      <View style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Text style={styles.title}>Horário do lembrete</Text>
          <Text style={styles.description}>Selecione a hora e os minutos</Text>
          <Text style={styles.preview}>{pad(hour)}:{pad(minute)}</Text>

          <View style={styles.columns}>
            <View style={styles.column}>
              <Text style={styles.columnTitle}>Horas</Text>
              <FlatList
                initialScrollIndex={initialTime.hour}
                data={HOURS}
                keyExtractor={(item) => String(item)}
                getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
                style={styles.list}
                keyboardShouldPersistTaps="always"
                showsVerticalScrollIndicator
                renderItem={({ item }) => renderNumber(item, item === hour, setHour)}
              />
            </View>
            <Text style={styles.colon}>:</Text>
            <View style={styles.column}>
              <Text style={styles.columnTitle}>Minutos</Text>
              <FlatList
                initialScrollIndex={initialTime.minute}
                data={MINUTES}
                keyExtractor={(item) => String(item)}
                getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
                style={styles.list}
                keyboardShouldPersistTaps="always"
                showsVerticalScrollIndicator
                renderItem={({ item }) => renderNumber(item, item === minute, setMinute)}
              />
            </View>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity accessibilityRole="button" style={styles.cancelButton} onPress={onCancel}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={styles.confirmButton} onPress={() => onConfirm(`${pad(hour)}:${pad(minute)}`)}>
              <Text style={styles.confirmText}>Confirmar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000000CC', justifyContent: 'center', paddingHorizontal: 24 },
  dialog: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 20, maxWidth: 420, width: '100%', alignSelf: 'center' },
  title: { color: colors.text, fontSize: 20, fontWeight: 'bold', textAlign: 'center' },
  description: { color: colors.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 6 },
  preview: { color: colors.primary, fontSize: 32, fontWeight: 'bold', textAlign: 'center', marginVertical: 18 },
  columns: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  column: { flex: 1, maxWidth: 120 },
  columnTitle: { color: colors.textSecondary, fontSize: 13, fontWeight: '600', textAlign: 'center', marginBottom: 8 },
  list: { height: 220, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.background },
  number: { height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: 8, marginHorizontal: 5 },
  selectedNumber: { backgroundColor: colors.primary + '28', borderWidth: 1, borderColor: colors.primary },
  numberText: { color: colors.textSecondary, fontSize: 18 },
  selectedNumberText: { color: colors.primary, fontWeight: 'bold' },
  colon: { fontSize: 28, color: colors.text, marginTop: 20 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 22 },
  cancelButton: { flex: 1, alignItems: 'center', padding: 13, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  cancelText: { color: colors.text, fontWeight: '600' },
  confirmButton: { flex: 1, alignItems: 'center', padding: 13, borderRadius: 8, backgroundColor: colors.primary },
  confirmText: { color: colors.textOnPrimary, fontWeight: 'bold' },
});
