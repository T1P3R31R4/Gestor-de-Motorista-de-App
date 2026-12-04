import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export type TransactionType = 'RECEITA' | 'DESPESA' | 'COMBUSTIVEL';

interface TransactionCardProps {
  iconName: React.ComponentProps<typeof Ionicons>['name'];
  iconColor: string;
  description: string;
  details: string;
  date: string;
  amount: number;
  amountPending?: boolean;
  amountColor: string;
  sinal: '+' | '-';
  onDelete?: () => void;
  showBadge?: boolean;
  badgeText?: string;
}

export default function TransactionCard({
  iconName,
  iconColor,
  description,
  details,
  date,
  amount,
  amountColor,
  amountPending,
  sinal,
  onDelete,
  showBadge,
  badgeText,
}: TransactionCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.cardRow}>
        <View style={[styles.iconBox, { backgroundColor: iconColor + '20' }]}>
          <Ionicons name={iconName} size={24} color={iconColor} />
        </View>
        <View style={styles.content}>
          <View style={styles.titleRow}>
            <Text style={styles.cardTitle}>{description}</Text>
            {showBadge && badgeText && (
              <View style={[styles.badge, { backgroundColor: colors.personal }]}>
                <Text style={styles.badgeText}>{badgeText}</Text>
              </View>
            )}
          </View>
          <Text style={styles.cardDetail}>{details}</Text>
          <Text style={styles.cardDate}>{date}</Text>
        </View>
        <View style={styles.amountColumn}>
          <Text style={[styles.amountText, { color: amountColor }]}>
            {amountPending ? 'Pendente' : `${sinal} R$ ${amount.toFixed(2)}`}
          </Text>
          {onDelete && (
            <TouchableOpacity onPress={onDelete} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="trash-outline" size={18} color={colors.danger} style={styles.deleteIcon} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    marginLeft: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8,
  },
  badgeText: {
    color: colors.textOnPrimary,
    fontSize: 10,
    fontWeight: 'bold',
  },
  cardDetail: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  cardDate: {
    color: colors.muted,
    fontSize: 10,
    marginTop: 4,
  },
  amountColumn: {
    alignItems: 'flex-end',
  },
  amountText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  deleteIcon: {
    marginTop: 5,
  },
});
