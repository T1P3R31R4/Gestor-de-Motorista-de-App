import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ConfigSegurancaScreen() {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.contentContainer, { paddingBottom: Math.max(insets.bottom, 16) + 32 }]}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Segurança</Text>
        <Text style={styles.subtitle}>Privacidade, autenticação e proteção de dados</Text>
      </View>

      {/* Banner Destaque Em Breve */}
      <View style={styles.highlightBanner}>
        <View style={styles.highlightIconContainer}>
          <Ionicons name="shield-checkmark" size={32} color={colors.accentGold} />
        </View>
        <View style={styles.highlightTextContainer}>
          <Text style={styles.highlightTitle}>Segurança Avançada</Text>
          <Text style={styles.highlightDesc}>
            Em breve: Alteração de senha, autenticação em duas etapas (2FA) e sincronização criptografada ponta a ponta.
          </Text>
        </View>
      </View>

      {/* Card Biometria */}
      <View style={[styles.card, styles.disabledCard]}>
        <View style={styles.cardHeaderRowSpace}>
          <View style={styles.cardHeaderLeft}>
            <Ionicons name="finger-print-outline" size={24} color={colors.primary} />
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.cardTitle}>Bloqueio por Biometria</Text>
              <Text style={styles.cardSubtitle}>Impressão digital ou reconhecimento facial</Text>
            </View>
          </View>
          <View style={styles.badgeSoon}>
            <Text style={styles.badgeSoonText}>EM BREVE</Text>
          </View>
        </View>
        <Text style={styles.cardDesc}>
          Exige confirmação biométrica ao abrir o aplicativo para impedir acesso não autorizado ao seu faturamento.
        </Text>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Ativar proteção biométrica</Text>
          <Switch value={false} disabled trackColor={{ false: colors.switchTrack, true: colors.primary }} />
        </View>
      </View>

      {/* Card PIN de Acesso */}
      <View style={[styles.card, styles.disabledCard]}>
        <View style={styles.cardHeaderRowSpace}>
          <View style={styles.cardHeaderLeft}>
            <Ionicons name="keypad-outline" size={24} color={colors.accentBlue} />
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.cardTitle}>Código PIN Numérico</Text>
              <Text style={styles.cardSubtitle}>Senha de 4 a 6 dígitos</Text>
            </View>
          </View>
          <View style={styles.badgeSoon}>
            <Text style={styles.badgeSoonText}>EM BREVE</Text>
          </View>
        </View>
        <Text style={styles.cardDesc}>
          Configura uma senha numérica rápida caso o leitor biométrico falhe ou não esteja disponível.
        </Text>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Exigir PIN na inicialização</Text>
          <Switch value={false} disabled trackColor={{ false: colors.switchTrack, true: colors.primary }} />
        </View>
      </View>

      {/* Card Armazenamento Local Seguro */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRowSpace}>
          <View style={styles.cardHeaderLeft}>
            <Ionicons name="lock-closed-outline" size={24} color={colors.primary} />
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.cardTitle}>Armazenamento Local Seguro</Text>
              <Text style={styles.cardSubtitle}>Arquitetura Offline-First</Text>
            </View>
          </View>
          <View style={styles.badgeActive}>
            <Text style={styles.badgeActiveText}>ATIVO</Text>
          </View>
        </View>
        <Text style={styles.cardDesc}>
          Seus dados de faturamento, localização e despesas são armazenados exclusivamente na memória segura interna do seu smartphone via SQLite. Nenhuma informação financeira é enviada a servidores de terceiros.
        </Text>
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
    marginBottom: 20,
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
  highlightBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accentGold + '15',
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.accentGold + '35',
  },
  highlightIconContainer: {
    marginRight: 14,
  },
  highlightTextContainer: {
    flex: 1,
  },
  highlightTitle: {
    color: colors.accentGold,
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  highlightDesc: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  disabledCard: {
    opacity: 0.85,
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
    fontSize: 16,
    fontWeight: 'bold',
  },
  cardSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  cardDesc: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  switchLabel: {
    color: colors.mutedLight,
    fontSize: 14,
  },
  badgeSoon: {
    backgroundColor: colors.primary + '20',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeSoonText: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  badgeActive: {
    backgroundColor: colors.primary + '20',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeActiveText: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
});
