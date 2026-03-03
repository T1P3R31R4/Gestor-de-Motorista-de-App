import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface MonthSelectorProps {
  formattedMonth: string;
  onPrev: () => void;
  onNext: () => void;
  compact?: boolean;
}

export default function MonthSelector({
  formattedMonth,
  onPrev,
  onNext,
  compact = false,
}: MonthSelectorProps) {
  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <TouchableOpacity onPress={onPrev} style={styles.navButton}>
        <Ionicons
          name="chevron-back"
          size={compact ? 20 : 24}
          color={colors.text}
        />
      </TouchableOpacity>
      <Text style={[styles.label, compact && styles.labelCompact]}>
        {formattedMonth}
      </Text>
      <TouchableOpacity onPress={onNext} style={styles.navButton}>
        <Ionicons
          name="chevron-forward"
          size={compact ? 20 : 24}
          color={colors.text}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    padding: 10,
    borderRadius: 12,
    marginBottom: 10,
  },
  containerCompact: {
    backgroundColor: colors.inputBackground,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 0,
  },
  navButton: {
    padding: 5,
  },
  label: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  labelCompact: {
    fontSize: 12,
    marginHorizontal: 8,
  },
});
