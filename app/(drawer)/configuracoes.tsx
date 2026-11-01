import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
    exportDatabaseBackup,
    getAllSettings,
    importDatabaseBackup,
    resetFullDatabase,
} from '@/database/services';
import { logger } from '@/utils/logger';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useResetToOnboarding } from '../_layout';

export default function ConfiguracoesScreen() {
  const insets = useSafeAreaInsets();
  const { dados, salvarConfiguracoes, resetarBancoDeDados, atualizarDados } = useData();
  const resetToOnboarding = useResetToOnboarding();
  const router = useRouter();
  const [meta, setMeta] = useState('');
  const [consumo, setConsumo] = useState('');
  const [nome, setNome] = useState('');
  const [custoPrevisto, setCustoPrevisto] = useState('0.30');
  const [minTurnosRecomendacao, setMinTurnosRecomendacao] = useState('3');

  useEffect(() => {
    if (dados) {
      setMeta(dados.metaMensal.toString());
      setConsumo(dados.consumoEstimado.toString());
      setCustoPrevisto(dados.custoPrevisto.toString());
    }
  }, [dados]);

  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;

      (async () => {
        try {
          const s = await getAllSettings();
          if (cancelled) return;
          setNome(s['driver_name'] || '');
          setMinTurnosRecomendacao(s['recommendation_min_turns_window'] || '3');
        } catch (error) {
          logger.error({ context: 'Configuracoes.loadSettings', message: 'Falha ao carregar configuracoes do banco.', error });
          if (!cancelled) {
            Alert.alert('Erro', 'Nao foi possivel carregar as configuracoes do banco.');
          }
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleSalvar = async () => {
    const metaNum = parseMoney(meta);
    const consumoNum = parseMoney(consumo);
    const custoPrevistoNum = parseMoney(custoPrevisto, 0.30);
    const minTurnosNum = parseInt(minTurnosRecomendacao, 10);

    if (metaNum <= 0 || consumoNum <= 0) {
      Alert.alert('Erro', 'Digite valores válidos para meta e consumo.');
      return;
    }

    if (custoPrevistoNum < 0) {
      Alert.alert('Erro', 'O custo previsto deve ser maior ou igual a zero.');
      return;
    }

    if (!Number.isFinite(minTurnosNum) || minTurnosNum < 1 || minTurnosNum > 20) {
      Alert.alert('Erro', 'O minimo de turnos para recomendacao deve estar entre 1 e 20.');
      return;
    }

    try {
      await salvarConfiguracoes(metaNum, consumoNum, {
        driverName: nome.trim() || undefined,
        custoPrevisto: custoPrevistoNum,
        recomendacaoMinTurnosJanela: minTurnosNum,
      });

      Alert.alert('Sucesso', 'Configurações salvas! 💾', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error) {
      logger.error({ context: 'Configuracoes.handleSalvar', message: 'Falha ao salvar configuracoes.', error });
      Alert.alert('Erro', 'Nao foi possivel salvar as configuracoes.');
    }
  };

  const handleExportarBackup = async () => {
    try {
      await exportDatabaseBackup();
      Alert.alert('Sucesso', 'Backup exportado! Escolha onde salvar (Google Drive, arquivos, etc.)');
    } catch (error) {
      logger.error({ context: 'Configuracoes.handleExportarBackup', message: 'Falha ao exportar backup.', error });
      Alert.alert(
        'Erro',
        error instanceof Error ? error.message : 'Não foi possível exportar o backup.'
      );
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
        'Restaurar backup',
        `Arquivo selecionado: ${file.name ?? 'backup.json'}. Esta acao substitui os dados atuais. Continuar?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Restaurar',
            style: 'destructive',
            onPress: async () => {
              try {
                await importDatabaseBackup(content);
                await atualizarDados();
                Alert.alert(
                  'Sucesso',
                  'Backup restaurado com sucesso. Deseja recarregar as telas agora?',
                  [
                    {
                      text: 'Agora nao',
                      style: 'cancel',
                    },
                    {
                      text: 'Recarregar agora',
                      onPress: () => {
                        router.replace('/(drawer)');
                      },
                    },
                  ]
                );
              } catch (error) {
                logger.error({ context: 'Configuracoes.handleImportarBackup', message: 'Falha ao restaurar backup.', error });
                Alert.alert('Erro', error instanceof Error ? error.message : 'Falha ao restaurar backup.');
              }
            },
          },
        ]
      );
    } catch (error) {
      logger.error({ context: 'Configuracoes.handleImportarBackup', message: 'Falha ao selecionar arquivo de backup.', error });
      Alert.alert('Erro', error instanceof Error ? error.message : 'Falha ao selecionar arquivo de backup.');
    }
  };

  const handleResetFinanceiro = () => {
    Alert.alert(
      'Limpar dados financeiros',
      'Apaga corridas, abastecimentos e despesas. Manutenção e configurações são mantidos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            try {
              await resetarBancoDeDados();
            } catch (error) {
              logger.error({ context: 'Configuracoes.handleResetFinanceiro', message: 'Falha ao limpar dados financeiros.', error });
              Alert.alert('Erro', 'Nao foi possivel limpar os dados financeiros.');
            }
          },
        },
      ]
    );
  };

  const handleCarregarMock = () => {
    Alert.alert(
      'Carregar dados simulados',
      'Esta ação substitui todos os dados atuais por uma simulação realista de 6 meses com 3 veículos (Carro Elétrico de Passeio, Carro a Gasolina de Trabalho e Motocicleta de Passeio).',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Carregar Mock',
          onPress: async () => {
            try {
              await resetFullDatabase({ seedMocks: true });
              await atualizarDados();
              Alert.alert('Sucesso', 'Base recriada com dados simulados de 3 veículos e 6 meses!', [
                {
                  text: 'Ver Painel',
                  onPress: () => router.replace('/(drawer)'),
                },
              ]);
            } catch (error) {
              logger.error({ context: 'Configuracoes.handleCarregarMock', message: 'Falha ao carregar mocks.', error });
              Alert.alert('Erro', 'Não foi possível carregar os dados simulados.');
            }
          },
        },
      ]
    );
  };

  const handleResetCompleto = () => {
    Alert.alert(
      'Reset completo do App',
      'Apaga TODOS os dados e volta ao estado inicial, como se você nunca tivesse usado o app. Você verá a tela de configuração novamente. Use isso para testes ou para começar do zero.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, resetar tudo',
          style: 'destructive',
          onPress: async () => {
            try {
              await resetFullDatabase();
              resetToOnboarding?.resetToOnboarding();
            } catch (error) {
              logger.error({ context: 'Configuracoes.handleResetCompleto', message: 'Falha ao resetar aplicativo.', error });
              Alert.alert('Erro', 'Falha ao resetar. Tente novamente.');
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
      <View style={styles.header}>
        <Text style={styles.title}>Minha Garagem</Text>
        <Text style={styles.subtitle}>Ajustes finos do seu negócio</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="person-outline" size={24} color={colors.primary} />
          <Text style={styles.cardTitle}>Seu nome</Text>
        </View>
        <Text style={styles.cardDesc}>Como aparecer nas telas do app (opcional).</Text>
        <TextInput
          style={styles.input}
          value={nome}
          onChangeText={setNome}
          placeholder="Ex: João"
          placeholderTextColor={colors.muted}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="trophy-outline" size={24} color={colors.accentGold} />
          <Text style={styles.cardTitle}>Meta Mensal (R$)</Text>
        </View>
        <Text style={styles.cardDesc}>Quanto você quer faturar por mês?</Text>
        <TextInput
          style={styles.input}
          value={meta}
          onChangeText={setMeta}
          keyboardType="numeric"
          placeholder="Ex: 4000"
          placeholderTextColor={colors.muted}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="speedometer-outline" size={24} color={colors.accentBlue} />
          <Text style={styles.cardTitle}>Consumo Estimado (Km/L)</Text>
        </View>
        <Text style={styles.cardDesc}>
          Usado para calcular custos enquanto não temos dados reais de abastecimento suficientes.
        </Text>
        <TextInput
          style={styles.input}
          value={consumo}
          onChangeText={setConsumo}
          keyboardType="numeric"
          placeholder="Ex: 10.5"
          placeholderTextColor={colors.muted}
        />
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            ℹ️ Atualmente, o sistema está usando:
            <Text style={styles.infoTextBold}> {dados.consumoMedio > 0 ? `Real (${dados.consumoMedio} Km/L)` : `Estimado (${dados.consumoEstimado} Km/L)`}</Text>
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="car-sport-outline" size={24} color={colors.warning} />
          <Text style={styles.cardTitle}>Custo previsto por Km (R$)</Text>
        </View>
        <Text style={styles.cardDesc}>
          Taxa de desgaste do veículo (IPVA, seguro, manutenções, pneus). O valor médio de referência é R$ 0,30/km.
          Carros mais novos podem usar ~0,20; mais antigos ~0,40.
        </Text>
        <TextInput
          style={styles.input}
          value={custoPrevisto}
          onChangeText={setCustoPrevisto}
          keyboardType="decimal-pad"
          placeholder="0,30"
          placeholderTextColor={colors.muted}
        />
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            ℹ️ Custo total/km = (Gasolina ÷ Consumo) + Custo previsto
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="stats-chart-outline" size={24} color={colors.primary} />
          <Text style={styles.cardTitle}>Confianca da recomendacao</Text>
        </View>
        <Text style={styles.cardDesc}>
          Minimo de turnos por janela de 2 horas para liberar recomendacao de horario (ultimos 30 dias).
        </Text>
        <TextInput
          style={styles.input}
          value={minTurnosRecomendacao}
          onChangeText={setMinTurnosRecomendacao}
          keyboardType="numeric"
          placeholder="3"
          placeholderTextColor={colors.muted}
        />
      </View>

            {/* Atalho Garagem */}
      <TouchableOpacity
        style={[styles.card, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
        onPress={() => router.push('/veiculo')}
        activeOpacity={0.7}
      >
        <View style={styles.cardHeader}>
          <Ionicons name="car-sport-outline" size={24} color={colors.primary} />
          <Text style={styles.cardTitle}>Gerenciar Garagem</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
      </TouchableOpacity>

      <TouchableOpacity style={styles.saveButton} onPress={handleSalvar}>
        <Text style={styles.saveButtonText}>SALVAR ALTERAÇÕES</Text>
      </TouchableOpacity>

      <View style={styles.divider} />

      <TouchableOpacity
        style={[styles.dangerButton, styles.exportButton]}
        onPress={handleExportarBackup}
      >
        <Ionicons name="cloud-upload-outline" size={20} color={colors.primary} style={styles.dangerIcon} />
        <Text style={[styles.dangerText, { color: colors.primary }]}>Exportar backup</Text>
      </TouchableOpacity>
      <Text style={styles.dangerDesc}>
        Salva uma cópia dos seus dados em JSON para Google Drive ou onde quiser.
      </Text>

      <TouchableOpacity
        style={[styles.dangerButton, styles.exportButton]}
        onPress={handleImportarBackup}
      >
        <Ionicons name="cloud-download-outline" size={20} color={colors.primary} style={styles.dangerIcon} />
        <Text style={[styles.dangerText, { color: colors.primary }]}>Importar backup</Text>
      </TouchableOpacity>
      <Text style={styles.dangerDesc}>
        Restaura um backup JSON salvo no Drive/arquivos e sobrescreve os dados locais.
      </Text>

      <TouchableOpacity style={styles.dangerButton} onPress={handleResetFinanceiro}>
        <Ionicons name="trash-bin-outline" size={20} color={colors.danger} style={styles.dangerIcon} />
        <Text style={styles.dangerText}>Limpar dados financeiros</Text>
      </TouchableOpacity>
      <Text style={styles.dangerDesc}>
        Apaga corridas, abastecimentos e despesas. Mantém veículo e manutenção.
      </Text>

      <TouchableOpacity
        style={[styles.dangerButton, styles.resetFullButton]}
        onPress={handleResetCompleto}
      >
        <Ionicons name="refresh-outline" size={20} color={colors.warning} style={styles.dangerIcon} />
        <Text style={[styles.dangerText, { color: colors.warning }]}>Reset completo do App</Text>
      </TouchableOpacity>
      <Text style={styles.dangerDesc}>
        Zera tudo e volta à tela inicial de configuração. Útil para testes ou começar do zero.
      </Text>

      <TouchableOpacity
        style={[styles.dangerButton, styles.mockButton]}
        onPress={handleCarregarMock}
      >
        <Ionicons name="sparkles-outline" size={20} color={colors.accentBlue} style={styles.dangerIcon} />
        <Text style={[styles.dangerText, { color: colors.accentBlue }]}>Carregar dados simulados (3 Veículos / 6 Meses)</Text>
      </TouchableOpacity>
      <Text style={styles.dangerDesc}>
        Gera 6 meses de histórico com turnos Uber/99/SPX, despesas e manutenções adaptativas para simulação.
      </Text>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 20,
  },
  header: {
    marginTop: 20,
    marginBottom: 30,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.text,
  },
  subtitle: {
    fontSize: 16,
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  cardDesc: {
    color: colors.textSecondary,
    fontSize: 14,
    marginBottom: 15,
  },
  input: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 8,
    padding: 15,
    fontSize: 18,
    fontWeight: 'bold',
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoBox: {
    marginTop: 15,
    backgroundColor: colors.accentBlue + '20',
    padding: 10,
    borderRadius: 8,
  },
  infoText: {
    color: colors.accentBlue,
    fontSize: 12,
  },
  infoTextBold: {
    fontWeight: 'bold',
    color: colors.text,
  },
  saveButton: {
    backgroundColor: colors.primary,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 30,
  },
  saveButtonText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: 'bold',
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginBottom: 30,
  },
  dangerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 12,
    borderStyle: 'dashed',
    marginBottom: 15,
  },
  exportButton: {
    borderColor: colors.primary,
  },
  resetFullButton: {
    borderColor: colors.warning,
  },
  mockButton: {
    borderColor: colors.accentBlue,
  },
  dangerIcon: {
    marginRight: 10,
  },
  dangerText: {
    color: colors.danger,
    fontSize: 16,
    fontWeight: 'bold',
  },
  dangerDesc: {
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 50,
  },
});