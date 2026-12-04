import { hasProfessionalVehicle } from '@/utils/workActivities';
import WorkActivitiesCard from '@/components/WorkActivitiesCard';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { getAllSettings } from '@/database/services';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ConfigContaScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { dados, listaVeiculos, salvarConfiguracoes } = useData();

  const [nome, setNome] = useState('');
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;

      (async () => {
        try {
          const s = await getAllSettings();
          if (!cancelled) {
            setNome(s['driver_name'] || '');
            setLoading(false);
          }
        } catch (error) {
          logger.error({ context: 'ConfigConta.loadSettings', message: 'Falha ao carregar nome do motorista.', error });
          if (!cancelled) {
            setLoading(false);
          }
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleSalvar = async () => {
    if (salvando) return;
    setSalvando(true);
    try {
      await salvarConfiguracoes(dados.metaMensal, dados.consumoEstimado, {
        driverName: nome.trim() || undefined,
      });

      Alert.alert('Sucesso', 'Perfil atualizado com sucesso! 👤', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error) {
      logger.error({ context: 'ConfigConta.handleSalvar', message: 'Falha ao salvar perfil.', error });
      Alert.alert('Erro', 'Não foi possível salvar o nome do motorista.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: Math.max(insets.bottom, 16) + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.title}>Minha Conta</Text>
          <Text style={styles.subtitle}>Gerencie suas informações de perfil</Text>
        </View>

        {/* Card Nome */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="person-outline" size={24} color={colors.primary} />
            <Text style={styles.cardTitle}>Seu Nome</Text>
          </View>
          <Text style={styles.cardDesc}>Como você deseja ser chamado nas telas do aplicativo.</Text>
          <TextInput
            style={styles.input}
            value={nome}
            onChangeText={setNome}
            placeholder="Ex: João Silva"
            placeholderTextColor={colors.muted}
            editable={!loading}
          />
        </View>

        {hasProfessionalVehicle(listaVeiculos) && <WorkActivitiesCard />}

        {/* Card E-mail (Placeholder / Futuro) */}
        <View style={[styles.card, styles.disabledCard]}>
          <View style={styles.cardHeaderRowSpace}>
            <View style={styles.cardHeader}>
              <Ionicons name="mail-outline" size={22} color={colors.muted} />
              <Text style={[styles.cardTitle, { color: colors.mutedLight }]}>E-mail</Text>
            </View>
            <View style={styles.badgeSoon}>
              <Text style={styles.badgeSoonText}>EM BREVE</Text>
            </View>
          </View>
          <Text style={styles.cardDesc}>
            Para login em nuvem e sincronização entre múltiplos dispositivos.
          </Text>
          <TextInput
            style={[styles.input, styles.disabledInput]}
            value="motorista@exemplo.com"
            editable={false}
          />
        </View>

        {/* Card Telefone (Placeholder / Futuro) */}
        <View style={[styles.card, styles.disabledCard]}>
          <View style={styles.cardHeaderRowSpace}>
            <View style={styles.cardHeader}>
              <Ionicons name="call-outline" size={22} color={colors.muted} />
              <Text style={[styles.cardTitle, { color: colors.mutedLight }]}>Telefone / WhatsApp</Text>
            </View>
            <View style={styles.badgeSoon}>
              <Text style={styles.badgeSoonText}>EM BREVE</Text>
            </View>
          </View>
          <Text style={styles.cardDesc}>
            Para recuperação de conta e notificações importantes.
          </Text>
          <TextInput
            style={[styles.input, styles.disabledInput]}
            value="(11) 98765-4321"
            editable={false}
          />
        </View>

        <TouchableOpacity
          style={[styles.saveButton, salvando && styles.buttonDisabled]}
          onPress={handleSalvar}
          disabled={salvando}
          activeOpacity={0.8}
        >
          <Text style={styles.saveButtonText}>
            {salvando ? 'SALVANDO...' : 'SALVAR NOME'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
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
  disabledCard: {
    opacity: 0.75,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  cardHeaderRowSpace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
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
  input: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    fontWeight: 'bold',
    borderWidth: 1,
    borderColor: colors.border,
  },
  disabledInput: {
    backgroundColor: colors.surfaceElevated,
    color: colors.muted,
    borderColor: colors.borderLight,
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
  saveButton: {
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: 'bold',
  },
});
