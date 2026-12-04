import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface ConfigCategory {
  id: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  route: '/(drawer)/config-conta' | '/(drawer)/config-rastreamento' | '/(drawer)/config-dados' | '/(drawer)/config-notificacoes' | '/(drawer)/config-geral' | '/(drawer)/config-seguranca';
}

const CATEGORIES: ConfigCategory[] = [
  {
    id: 'conta',
    title: 'Minha Conta',
    subtitle: 'Nome do motorista, perfil e identificação',
    icon: 'person-circle-outline',
    iconColor: colors.primary,
    route: '/(drawer)/config-conta',
  },
  {
    id: 'rastreamento',
    title: 'Rastreamento',
    subtitle: 'Rastreamento em background e janelas de bloqueio',
    icon: 'navigate-circle-outline',
    iconColor: colors.accentGold,
    route: '/(drawer)/config-rastreamento',
  },
  {
    id: 'notificacoes',
    title: 'Notificações e Pendências',
    subtitle: 'Avisos de viagens e lembrete diário configurável',
    icon: 'notifications-outline',
    iconColor: colors.accentBlue,
    route: '/(drawer)/config-notificacoes',
  },
  {
    id: 'dados',
    title: 'Backup e Dados',
    subtitle: 'Exportar, restaurar backups e gerenciar banco',
    icon: 'cloud-outline',
    iconColor: colors.accentBlue,
    route: '/(drawer)/config-dados',
  },
  {
    id: 'geral',
    title: 'Geral',
    subtitle: 'Metas de faturamento, consumo e custo previsto',
    icon: 'options-outline',
    iconColor: colors.primary,
    route: '/(drawer)/config-geral',
  },
  {
    id: 'seguranca',
    title: 'Segurança',
    subtitle: 'Privacidade, biometria e autenticação',
    icon: 'shield-checkmark-outline',
    iconColor: colors.warning,
    route: '/(drawer)/config-seguranca',
  },
];

export default function ConfiguracoesHubScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.contentContainer, { paddingBottom: Math.max(insets.bottom, 16) + 32 }]}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Configurações</Text>
        <Text style={styles.subtitle}>Escolha uma categoria para ajustar preferências</Text>
      </View>

      <View style={styles.categoriesList}>
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat.id}
            style={styles.categoryCard}
            onPress={() => router.push(cat.route as any)}
            activeOpacity={0.7}
          >
            <View style={[styles.iconContainer, { backgroundColor: cat.iconColor + '15' }]}>
              <Ionicons name={cat.icon} size={26} color={cat.iconColor} />
            </View>

            <View style={styles.cardInfo}>
              <Text style={styles.cardTitle}>{cat.title}</Text>
              <Text style={styles.cardSubtitle} numberOfLines={2}>
                {cat.subtitle}
              </Text>
            </View>

            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        ))}
      </View>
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
  categoriesList: {
    gap: 14,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  cardInfo: {
    flex: 1,
    marginRight: 8,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  cardSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 17,
  },
});
