import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
  exportDatabaseBackup,
  importDatabaseBackup,
  resetFullDatabase,
} from '@/database/services';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResetToOnboarding } from '../_layout';

export default function ConfigDadosScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { resetarBancoDeDados, atualizarDados } = useData();
  const resetToOnboarding = useResetToOnboarding();
  const [loading, setLoading] = useState(false);

  const handleExportarBackup = async () => {
    try {
      setLoading(true);
      await exportDatabaseBackup();
      Alert.alert('Sucesso', 'Backup exportado! Escolha onde salvar (Google Drive, arquivos, etc.)');
    } catch (error) {
      logger.error({ context: 'ConfigDados.handleExportarBackup', message: 'Falha ao exportar backup.', error });
      Alert.alert(
        'Erro',
        error instanceof Error ? error.message : 'Não foi possível exportar o backup.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleImportarBackup = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (picked.canceled || !picked.assets?.length) return;

      const file = picked.assets[0];
      const content = await FileSystem.readAsStringAsync(file.uri, { encoding: 'utf8' });

      Alert.alert(
        'Restaurar Backup',
        `Arquivo selecionado: ${file.name ?? 'backup.json'}. Esta ação substituirá os dados atuais. Deseja continuar?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Restaurar',
            style: 'destructive',
            onPress: async () => {
              try {
                setLoading(true);
                await importDatabaseBackup(content);
                await atualizarDados();
                Alert.alert(
                  'Sucesso',
                  'Backup restaurado com sucesso! Deseja recarregar o painel agora?',
                  [
                    {
                      text: 'Mais tarde',
                      style: 'cancel',
                    },
                    {
                      text: 'Ir ao Painel',
                      onPress: () => {
                        router.replace('/(drawer)');
                      },
                    },
                  ]
                );
              } catch (error) {
                logger.error({ context: 'ConfigDados.handleImportarBackup', message: 'Falha ao restaurar backup.', error });
                Alert.alert('Erro', error instanceof Error ? error.message : 'Falha ao restaurar backup.');
              } finally {
                setLoading(false);
              }
            },
          },
        ]
      );
    } catch (error) {
      logger.error({ context: 'ConfigDados.handleImportarBackup', message: 'Falha ao selecionar arquivo de backup.', error });
      Alert.alert('Erro', error instanceof Error ? error.message : 'Falha ao selecionar arquivo de backup.');
    }
  };

  const handleResetFinanceiro = () => {
    Alert.alert(
      'Limpar Dados Financeiros',
      'Apaga corridas, abastecimentos e despesas. Seus veículos, manutenções e configurações serão mantidos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              await resetarBancoDeDados();
              Alert.alert('Sucesso', 'Dados financeiros limpos com sucesso.');
            } catch (error) {
              logger.error({ context: 'ConfigDados.handleResetFinanceiro', message: 'Falha ao limpar dados financeiros.', error });
              Alert.alert('Erro', 'Não foi possível limpar os dados financeiros.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleCarregarMock = () => {
    Alert.alert(
      'Carregar Dados Simulados',
      'Substitui os dados deste aparelho por seis meses de demonstração até hoje. Para guardar a base atual, exporte um backup antes de continuar.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Carregar Mock',
          onPress: async () => {
            try {
              setLoading(true);
              await resetFullDatabase({ seedMocks: true });
              await atualizarDados();
              Alert.alert('Sucesso', 'Base recriada com dados simulados de 3 veículos e 6 meses!', [
                {
                  text: 'Ver Painel',
                  onPress: () => router.replace('/(drawer)'),
                },
              ]);
            } catch (error) {
              logger.error({ context: 'ConfigDados.handleCarregarMock', message: 'Falha ao carregar mocks.', error });
              Alert.alert('Erro', 'Não foi possível carregar os dados simulados.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleResetCompleto = () => {
    Alert.alert(
      'Reset Completo do App',
      'Apaga TODOS os dados e volta ao estado inicial, como se você nunca tivesse usado o app. Você verá a tela de configuração inicial novamente.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, resetar tudo',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              await resetFullDatabase();
              resetToOnboarding?.resetToOnboarding();
            } catch (error) {
              logger.error({ context: 'ConfigDados.handleResetCompleto', message: 'Falha ao resetar aplicativo.', error });
              Alert.alert('Erro', 'Falha ao resetar. Tente novamente.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.contentContainer, { paddingBottom: Math.max(insets.bottom, 16) + 32 }]}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Backup e Dados</Text>
        <Text style={styles.subtitle}>Segurança dos seus registros e restauração</Text>
      </View>

      {loading && (
        <View style={styles.loadingBanner}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingBannerText}>Processando solicitação no banco de dados...</Text>
        </View>
      )}

      {/* Card Backup e Restauração */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="cloud-outline" size={24} color={colors.primary} />
          <Text style={styles.cardTitle}>Backup e Restauração</Text>
        </View>
        <Text style={styles.cardDesc}>
          Mantenha seus dados seguros exportando uma cópia criptografada/JSON para o seu Google Drive ou armazenamento interno.
        </Text>

        <TouchableOpacity
          style={[styles.actionButton, styles.exportButton]}
          onPress={handleExportarBackup}
          activeOpacity={0.7}
        >
          <Ionicons name="cloud-upload-outline" size={20} color={colors.primary} style={styles.buttonIcon} />
          <Text style={[styles.actionButtonText, { color: colors.primary }]}>Exportar Backup Completo</Text>
        </TouchableOpacity>
        <Text style={styles.actionDesc}>
          Salva uma cópia de todos os seus turnos, despesas, veículos e histórico.
        </Text>

        <TouchableOpacity
          style={[styles.actionButton, styles.exportButton]}
          onPress={handleImportarBackup}
          activeOpacity={0.7}
        >
          <Ionicons name="cloud-download-outline" size={20} color={colors.primary} style={styles.buttonIcon} />
          <Text style={[styles.actionButtonText, { color: colors.primary }]}>Importar / Restaurar Backup</Text>
        </TouchableOpacity>
        <Text style={styles.actionDesc}>
          Restaura um arquivo de backup (.json) previamente exportado.
        </Text>
      </View>

      {/* Card Gerenciamento e Limpeza */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="trash-bin-outline" size={24} color={colors.danger} />
          <Text style={styles.cardTitle}>Gerenciamento e Limpeza</Text>
        </View>
        <Text style={styles.cardDesc}>
          Ações avançadas para manutenção do banco de dados ou início de um novo período fiscal.
        </Text>

        <TouchableOpacity
          style={[styles.actionButton, styles.dangerButton]}
          onPress={handleResetFinanceiro}
          activeOpacity={0.7}
        >
          <Ionicons name="trash-outline" size={20} color={colors.danger} style={styles.buttonIcon} />
          <Text style={[styles.actionButtonText, { color: colors.danger }]}>Limpar Dados Financeiros</Text>
        </TouchableOpacity>
        <Text style={styles.actionDesc}>
          Apaga corridas, abastecimentos e despesas. Mantém veículos cadastrados e histórico de manutenção.
        </Text>

        <TouchableOpacity
          style={[styles.actionButton, styles.resetFullButton]}
          onPress={handleResetCompleto}
          activeOpacity={0.7}
        >
          <Ionicons name="refresh-outline" size={20} color={colors.warning} style={styles.buttonIcon} />
          <Text style={[styles.actionButtonText, { color: colors.warning }]}>Reset Completo do App</Text>
        </TouchableOpacity>
        <Text style={styles.actionDesc}>
          Zera toda a base e retorna à tela de boas-vindas do Onboarding.
        </Text>

        <TouchableOpacity
          style={[styles.actionButton, styles.mockButton]}
          onPress={handleCarregarMock}
          activeOpacity={0.7}
        >
          <Ionicons name="sparkles-outline" size={20} color={colors.accentBlue} style={styles.buttonIcon} />
          <Text style={[styles.actionButtonText, { color: colors.accentBlue }]}>
            Carregar Dados Simulados (3 Veículos)
          </Text>
        </TouchableOpacity>
        <Text style={styles.actionDesc}>
          Seis meses até hoje. Onix de passageiros, Dolphin de passageiros e entregas, e moto de passeio. Inclui turnos, mapas, pendências, manutenção e recargas.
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
  loadingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    gap: 10,
  },
  loadingBannerText: {
    color: colors.text,
    fontSize: 13,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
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
    marginBottom: 16,
    lineHeight: 18,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 6,
  },
  buttonIcon: {
    marginRight: 8,
  },
  actionButtonText: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  exportButton: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + '10',
  },
  dangerButton: {
    borderColor: colors.danger,
    backgroundColor: colors.danger + '10',
    borderStyle: 'dashed',
  },
  resetFullButton: {
    borderColor: colors.warning,
    backgroundColor: colors.warning + '10',
    borderStyle: 'dashed',
  },
  mockButton: {
    borderColor: colors.accentBlue,
    backgroundColor: colors.accentBlue + '10',
  },
  actionDesc: {
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 18,
    lineHeight: 16,
  },
});
