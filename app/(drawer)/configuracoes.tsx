import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
    deleteTrackingBlackout,
    exportDatabaseBackup,
    getAllSettings,
    getTrackingAutoEnabled,
    getTrackingBlackouts,
    importDatabaseBackup,
    insertTrackingBlackout,
    resetFullDatabase,
    setTrackingAutoEnabled,
    toggleTrackingBlackout,
    TrackingBlackout,
} from '@/database/services';
import { formatTimeInput, isValidTime } from '@/utils/blackoutRules';
import { syncGhostTrackingState } from '@/utils/backgroundTracking';
import { requestCascadingTrackingPermissions } from '@/utils/trackingPermissions';
import { logger } from '@/utils/logger';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, Modal, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useResetToOnboarding } from '../_layout';

const WEEK_DAYS = [
  { label: 'D', name: 'Dom', index: 0 },
  { label: 'S', name: 'Seg', index: 1 },
  { label: 'T', name: 'Ter', index: 2 },
  { label: 'Q', name: 'Qua', index: 3 },
  { label: 'Q', name: 'Qui', index: 4 },
  { label: 'S', name: 'Sex', index: 5 },
  { label: 'S', name: 'Sáb', index: 6 },
];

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
  const [trackingAuto, setTrackingAuto] = useState(false);
  const [blackouts, setBlackouts] = useState<TrackingBlackout[]>([]);
  const [isAddingBlackout, setIsAddingBlackout] = useState(false);
  const [newStartTime, setNewStartTime] = useState('22:00');
  const [newEndTime, setNewEndTime] = useState('06:00');
  const [newDaysOfWeek, setNewDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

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
          const [s, trackingEnabled, blackoutsList] = await Promise.all([
            getAllSettings(),
            getTrackingAutoEnabled(),
            getTrackingBlackouts(),
          ]);
          if (cancelled) return;
          setNome(s['driver_name'] || '');
          setMinTurnosRecomendacao(s['recommendation_min_turns_window'] || '3');
          setTrackingAuto(trackingEnabled);
          setBlackouts(blackoutsList);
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

  const handleToggleTrackingAuto = async (value: boolean) => {
    try {
      if (value) {
        const perms = await requestCascadingTrackingPermissions({
          requireBackground: true,
          showRationaleAlert: true,
        });

        if (!perms.foregroundGranted) {
          setTrackingAuto(false);
          return;
        }

        if (!perms.backgroundGranted) {
          Alert.alert(
            'Permissão em Segundo Plano Não Concedida',
            'Para que o rastreamento automático funcione com o celular bloqueado ou fora do app, selecione "Permitir o tempo todo" na permissão de localização. O rastreamento automático permanecerá desativado.'
          );
          setTrackingAuto(false);
          return;
        }
      }

      await setTrackingAutoEnabled(value);
      setTrackingAuto(value);
      await syncGhostTrackingState().catch(() => {});
      if (value) {
        Alert.alert(
          'Rastreamento Automático Ativado 🛰️',
          'O aplicativo monitorará deslocamentos compatíveis com viagens em segundo plano, respeitando suas janelas de bloqueio configuradas.'
        );
      }
    } catch (error) {
      logger.error({ context: 'Configuracoes.handleToggleTrackingAuto', message: 'Erro ao alterar rastreamento.', error });
      Alert.alert('Erro', 'Não foi possível alterar o status do rastreamento.');
    }
  };

  const handleToggleBlackout = async (id: number, enabled: boolean) => {
    try {
      await toggleTrackingBlackout(id, enabled);
      setBlackouts((prev) =>
        prev.map((b) => (b.id === id ? { ...b, enabled } : b))
      );
    } catch (error) {
      logger.error({ context: 'Configuracoes.handleToggleBlackout', message: 'Erro ao alternar janela.', error });
      Alert.alert('Erro', 'Não foi possível atualizar a janela de bloqueio.');
    }
  };

  const handleDeleteBlackout = (id: number) => {
    Alert.alert(
      'Excluir Janela',
      'Deseja realmente remover esta janela de bloqueio?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTrackingBlackout(id);
              setBlackouts((prev) => prev.filter((b) => b.id !== id));
            } catch (error) {
              logger.error({ context: 'Configuracoes.handleDeleteBlackout', message: 'Erro ao excluir janela.', error });
              Alert.alert('Erro', 'Não foi possível remover a janela de bloqueio.');
            }
          },
        },
      ]
    );
  };

  const toggleDaySelection = (dayIndex: number) => {
    setNewDaysOfWeek((prev) => {
      if (prev.includes(dayIndex)) {
        return prev.filter((d) => d !== dayIndex);
      } else {
        return [...prev, dayIndex].sort();
      }
    });
  };

  const handleSaveBlackout = async () => {
    if (!isValidTime(newStartTime) || !isValidTime(newEndTime)) {
      Alert.alert('Horário Inválido', 'Digite horários válidos no formato HH:mm (ex: 22:00 e 06:00).');
      return;
    }

    if (newDaysOfWeek.length === 0) {
      Alert.alert('Selecione os Dias', 'Selecione pelo menos um dia da semana para a janela de bloqueio.');
      return;
    }

    try {
      await insertTrackingBlackout({
        start_time: newStartTime.trim(),
        end_time: newEndTime.trim(),
        days_of_week: newDaysOfWeek,
        enabled: true,
      });

      const updated = await getTrackingBlackouts();
      setBlackouts(updated);
      setIsAddingBlackout(false);
      Alert.alert('Sucesso', 'Janela de bloqueio adicionada com sucesso! 🛡️');
    } catch (error) {
      logger.error({ context: 'Configuracoes.handleSaveBlackout', message: 'Erro ao salvar janela.', error });
      Alert.alert('Erro', 'Não foi possível salvar a nova janela de bloqueio.');
    }
  };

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

      {/* SEÇÃO RASTREAMENTO AUTOMÁTICO */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRowSpace}>
          <View style={styles.cardHeaderLeft}>
            <Ionicons name="navigate-circle-outline" size={24} color={colors.primary} />
            <Text style={styles.cardTitle}>Rastreamento Automático</Text>
          </View>
          <Switch
            value={trackingAuto}
            onValueChange={handleToggleTrackingAuto}
            trackColor={{ false: colors.switchTrack, true: colors.primary }}
            thumbColor={trackingAuto ? colors.textOnPrimary : colors.switchThumbOff}
          />
        </View>

        <Text style={styles.cardDesc}>
          Rastreamento inteligente em segundo plano ("fantasma"). Detecta quando você está se deslocando e registra percursos de forma contínua.
        </Text>

        <View style={[styles.statusBadge, trackingAuto ? styles.statusBadgeActive : styles.statusBadgeInactive]}>
          <Ionicons
            name={trackingAuto ? 'radio-outline' : 'pause-circle-outline'}
            size={18}
            color={trackingAuto ? colors.primary : colors.muted}
          />
          <Text style={[styles.statusBadgeText, { color: trackingAuto ? colors.primary : colors.muted }]}>
            {trackingAuto ? 'Rastreamento inteligente ATIVO' : 'Rastreamento automático PAUSADO'}
          </Text>
        </View>

        <View style={styles.cardDivider} />

        {/* Subseção Janelas de Bloqueio (Blackouts) */}
        <View style={styles.blackoutHeaderRow}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.accentGold} style={{ marginRight: 6 }} />
              <Text style={styles.blackoutTitle}>Janelas de Bloqueio</Text>
            </View>
            <Text style={styles.blackoutSubtitle}>
              Horários e dias onde o rastreamento é pausado (ex: uso pessoal).
            </Text>
          </View>

          <TouchableOpacity
            style={styles.newBlackoutButton}
            onPress={() => {
              setNewStartTime('22:00');
              setNewEndTime('06:00');
              setNewDaysOfWeek([0, 1, 2, 3, 4, 5, 6]);
              setIsAddingBlackout(true);
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="add" size={16} color={colors.textOnPrimary} />
            <Text style={styles.newBlackoutButtonText}>+ Nova Janela</Text>
          </TouchableOpacity>
        </View>

        {blackouts.length === 0 ? (
          <View style={styles.emptyBlackouts}>
            <Ionicons name="time-outline" size={24} color={colors.muted} />
            <Text style={styles.emptyBlackoutsText}>
              Nenhuma janela cadastrada. O app rastreará 24 horas por dia enquanto estiver ativado.
            </Text>
          </View>
        ) : (
          <View style={styles.blackoutsContainer}>
            {blackouts.map((b) => (
              <View key={b.id} style={styles.blackoutCard}>
                <View style={styles.blackoutCardTop}>
                  <View style={styles.blackoutTimeBadge}>
                    <Ionicons name="time-outline" size={15} color={colors.text} style={{ marginRight: 6 }} />
                    <Text style={styles.blackoutTimeText}>
                      {b.start_time} às {b.end_time}
                    </Text>
                  </View>
                  <View style={styles.blackoutCardActions}>
                    <Switch
                      value={b.enabled}
                      onValueChange={(val) => handleToggleBlackout(b.id, val)}
                      trackColor={{ false: colors.switchTrack, true: colors.primary }}
                      thumbColor={b.enabled ? colors.textOnPrimary : colors.switchThumbOff}
                    />
                    <TouchableOpacity
                      onPress={() => handleDeleteBlackout(b.id)}
                      style={styles.deleteButton}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Bolinhas dos dias da semana */}
                <View style={styles.bubblesRow}>
                  {WEEK_DAYS.map((day) => {
                    const isActive = b.days_of_week.includes(day.index);
                    return (
                      <View
                        key={day.index}
                        style={[
                          styles.bubbleIndicator,
                          isActive ? styles.bubbleIndicatorActive : styles.bubbleIndicatorInactive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.bubbleText,
                            isActive ? styles.bubbleTextActive : styles.bubbleTextInactive,
                          ]}
                        >
                          {day.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}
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

      {/* MODAL NOVA JANELA DE BLOQUEIO */}
      <Modal
        visible={isAddingBlackout}
        transparent
        animationType="fade"
        onRequestClose={() => setIsAddingBlackout(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="shield-outline" size={22} color={colors.accentGold} style={{ marginRight: 8 }} />
                <Text style={styles.modalTitle}>Nova Janela de Bloqueio</Text>
              </View>
              <TouchableOpacity onPress={() => setIsAddingBlackout(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalDescription}>
              Defina o período em que o rastreamento automático será ignorado para preservar sua privacidade.
            </Text>

            <View style={styles.timeInputsRow}>
              <View style={styles.timeInputBox}>
                <Text style={styles.inputFieldLabel}>Hora Início</Text>
                <TextInput
                  style={styles.timeInputField}
                  value={newStartTime}
                  onChangeText={(val) => setNewStartTime(formatTimeInput(val))}
                  placeholder="22:00"
                  placeholderTextColor={colors.muted}
                  keyboardType="numeric"
                  maxLength={5}
                />
              </View>
              <View style={styles.timeInputBox}>
                <Text style={styles.inputFieldLabel}>Hora Fim</Text>
                <TextInput
                  style={styles.timeInputField}
                  value={newEndTime}
                  onChangeText={(val) => setNewEndTime(formatTimeInput(val))}
                  placeholder="06:00"
                  placeholderTextColor={colors.muted}
                  keyboardType="numeric"
                  maxLength={5}
                />
              </View>
            </View>

            <Text style={[styles.inputFieldLabel, { marginTop: 16, marginBottom: 8 }]}>
              Dias da Semana (toque nas bolinhas para marcar):
            </Text>
            <View style={styles.bubblesSelectorRow}>
              {WEEK_DAYS.map((day) => {
                const isSelected = newDaysOfWeek.includes(day.index);
                return (
                  <TouchableOpacity
                    key={day.index}
                    style={[
                      styles.daySelectorBubble,
                      isSelected && styles.daySelectorBubbleSelected,
                    ]}
                    onPress={() => toggleDaySelection(day.index)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.daySelectorBubbleText,
                        isSelected && styles.daySelectorBubbleTextSelected,
                      ]}
                    >
                      {day.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Presets rápidos */}
            <View style={styles.presetButtonsRow}>
              <TouchableOpacity
                style={styles.presetButton}
                onPress={() => setNewDaysOfWeek([0, 1, 2, 3, 4, 5, 6])}
              >
                <Text style={styles.presetButtonText}>Todos</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetButton}
                onPress={() => setNewDaysOfWeek([1, 2, 3, 4, 5])}
              >
                <Text style={styles.presetButtonText}>Seg a Sex</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetButton}
                onPress={() => setNewDaysOfWeek([0, 6])}
              >
                <Text style={styles.presetButtonText}>Finais de Semana</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setIsAddingBlackout(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleSaveBlackout}
              >
                <Text style={styles.modalConfirmBtnText}>Salvar Janela</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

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
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginTop: 4,
  },
  statusBadgeActive: {
    backgroundColor: colors.primary + '1A',
    borderWidth: 1,
    borderColor: colors.primary + '4D',
  },
  statusBadgeInactive: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusBadgeText: {
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  cardDivider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: 16,
  },
  blackoutHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  blackoutTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
  },
  blackoutSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  newBlackoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  newBlackoutButtonText: {
    color: colors.textOnPrimary,
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: 4,
  },
  emptyBlackouts: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  emptyBlackoutsText: {
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  blackoutsContainer: {
    gap: 10,
  },
  blackoutCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  blackoutCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  blackoutTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  blackoutTimeText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: 'bold',
  },
  blackoutCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteButton: {
    padding: 6,
    marginLeft: 4,
  },
  bubblesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  bubbleIndicator: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  bubbleIndicatorActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  bubbleIndicatorInactive: {
    backgroundColor: colors.background,
    borderColor: colors.border,
  },
  bubbleText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  bubbleTextActive: {
    color: colors.textOnPrimary,
  },
  bubbleTextInactive: {
    color: colors.muted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  modalDescription: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: 16,
    lineHeight: 18,
  },
  timeInputsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timeInputBox: {
    flex: 1,
  },
  inputFieldLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  timeInputField: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 8,
    padding: 12,
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubblesSelectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 4,
  },
  daySelectorBubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.border,
  },
  daySelectorBubbleSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  daySelectorBubbleText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: colors.textSecondary,
  },
  daySelectorBubbleTextSelected: {
    color: colors.textOnPrimary,
  },
  presetButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 8,
    marginTop: 12,
    marginBottom: 20,
  },
  presetButton: {
    backgroundColor: colors.surfaceElevated,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetButtonText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalCancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  modalCancelBtnText: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  modalConfirmBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  modalConfirmBtnText: {
    color: colors.textOnPrimary,
    fontSize: 15,
    fontWeight: 'bold',
  },
});