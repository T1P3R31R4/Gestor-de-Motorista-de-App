import { colors } from '@/constants/AppColors';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface DashboardCardProps {
  title: string;
  value: string | number;
  unit: string;
  alertColor?: string;
}

export default function DashboardCard({ title, value, unit, alertColor }: DashboardCardProps) {
  return (
    <View style={[styles.card, alertColor ? { borderColor: alertColor, borderWidth: 1 } : null]}>
      <Text style={styles.label}>{title}</Text>
      <Text style={[styles.value, alertColor ? { color: alertColor } : null]}>
        {unit} {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    padding: 20,
    borderRadius: 12,
    marginBottom: 12,
    width: '48%', 
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 8,
    fontWeight: '600',
  },
  value: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
});