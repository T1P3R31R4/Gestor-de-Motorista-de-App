import { OfferCostSettings } from '@/components/OfferCostSettings';
import { consumptionUnit } from '@/utils/vehicleEnergy';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { getAllSettings } from '@/database/services';
import { logger } from '@/utils/logger';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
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

export default function ConfigGeralScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { dados, salvarConfiguracoes, veiculoAtivo } = useData();

  const [meta, setMeta] = useState('');
  const [consumo, setConsumo] = useState('');
  const [custoPrevisto, setCustoPrevisto] = useState('0.30');
  const [minTurnosRecomendacao, setMinTurnosRecomendacao] = useState('3');
  const [driverName, setDriverName] = useState<string | undefined>(undefined);
  const [salvando, setSalvando] = useState(false);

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
          setMinTurnosRecomendacao(s['recommendation_min_turns_window'] || '3');
          setDriverName(s['driver_name']);
        } catch (error) {
          logger.error({ context: 'ConfigGeral.loadSettings', message: 'Falha ao carregar configurações gerais.', error });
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
      Alert.alert('Erro', 'O mínimo de turnos para recomendação deve estar entre 1 e 20.');
      return;
    }

    setSalvando(true);
    try {
      await salvarConfiguracoes(metaNum, consumoNum, {
        driverName,
        custoPrevisto: custoPrevistoNum,
        recomendacaoMinTurnosJanela: minTurnosNum,
      });

      Alert.alert('Sucesso', 'Configurações gerais salvas! ⚙️', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error) {
      logger.error({ context: 'ConfigGeral.handleSalvar', message: 'Falha ao salvar configurações gerais.', error });
      Alert.alert('Erro', 'Não foi possível salvar as configurações gerais.');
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
          <Text style={styles.title}>Geral</Text>
          <Text style={styles.subtitle}>Parâmetros operacionais e preferências</Text>
        </View>

        {/* Card Meta Mensal */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="trophy-outline" size={24} color={colors.accentGold} />
            <Text style={styles.cardTitle}>Meta Mensal (R$)</Text>
          </View>
          <Text style={styles.cardDesc}>Quanto você planeja faturar por mês para o cálculo de progresso.</Text>
          <TextInput
            style={styles.input}
            value={meta}
            onChangeText={setMeta}
            keyboardType="numeric"
            placeholder="Ex: 4000"
            placeholderTextColor={colors.muted}
          />
        </View>

        {/* Card Consumo Estimado */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="speedometer-outline" size={24} color={colors.accentBlue} />
            <Text style={styles.cardTitle}>Consumo estimado ({consumptionUnit(veiculoAtivo?.car_fuel)})</Text>
          </View>
          <Text style={styles.cardDesc}>
            Usado para calcular custos enquanto o histórico do veículo for insuficiente.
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
              ℹ️ Atualmente em uso:
              <Text style={styles.infoTextBold}>
                {' '}
                {dados?.consumoMedio && dados.consumoMedio > 0
                  ? `Real (${dados.consumoMedio} ${consumptionUnit(veiculoAtivo?.car_fuel)})`
                  : `Estimado (${dados?.consumoEstimado || 10} ${consumptionUnit(veiculoAtivo?.car_fuel)})`}
              </Text>
            </Text>
          </View>
        </View>

        {/* Card Custo Previsto / Km */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="car-sport-outline" size={24} color={colors.warning} />
            <Text style={styles.cardTitle}>Custo Previsto por Km (R$)</Text>
          </View>
          <Text style={styles.cardDesc}>
            Provisão por km do veículo ativo para desgaste e demais custos previstos. Confira o valor para o seu veículo.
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
              Custo estimado por km = combustível ou recarga por km + provisão por km.
            </Text>
          </View>
        </View>

        {/* Card Confiança da Recomendação */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="stats-chart-outline" size={24} color={colors.primary} />
            <Text style={styles.cardTitle}>Confiança da Recomendação</Text>
          </View>
          <Text style={styles.cardDesc}>
            Mínimo de turnos por janela de 2 horas para liberar insights e recomendações de melhores horários (últimos 30 dias).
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
          style={[styles.card, styles.shortcutCard]}
          onPress={() => router.push('/veiculo')}
          activeOpacity={0.7}
        >
          <View style={styles.cardHeader}>
            <Ionicons name="car-outline" size={24} color={colors.primary} />
            <Text style={styles.cardTitle}>Gerenciar Minha Garagem</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
        </TouchableOpacity>

        {veiculoAtivo && dados && (
          <OfferCostSettings key={veiculoAtivo.id} vehicleId={veiculoAtivo.id} fuel={veiculoAtivo.car_fuel}
            historyCost={dados.energyCostKm} measuredConsumption={dados.consumoMedio}
            reserve={dados.custoPrevisto} />
        )}

        {/* Botão Salvar */}
        <TouchableOpacity
          style={[styles.saveButton, salvando && styles.buttonDisabled]}
          onPress={handleSalvar}
          disabled={salvando}
          activeOpacity={0.8}
        >
          <Text style={styles.saveButtonText}>
            {salvando ? 'SALVANDO...' : 'SALVAR ALTERAÇÕES'}
          </Text>
        </TouchableOpacity>

        {/* Preferências Futuras */}
        <View style={[styles.card, styles.disabledCard]}>
          <View style={styles.cardHeaderRowSpace}>
            <View style={styles.cardHeader}>
              <Ionicons name="color-palette-outline" size={22} color={colors.muted} />
              <Text style={[styles.cardTitle, { color: colors.mutedLight }]}>Aparência e Tema</Text>
            </View>
            <View style={styles.badgeSoon}>
              <Text style={styles.badgeSoonText}>EM BREVE</Text>
            </View>
          </View>
          <Text style={styles.cardDesc}>
            Escolha entre Tema Escuro (padrão OLED), Tema Claro e Automático com o sistema.
          </Text>
        </View>

        <View style={[styles.card, styles.disabledCard]}>
          <View style={styles.cardHeaderRowSpace}>
            <View style={styles.cardHeader}>
              <Ionicons name="notifications-outline" size={22} color={colors.muted} />
              <Text style={[styles.cardTitle, { color: colors.mutedLight }]}>Notificações e Resumos</Text>
            </View>
            <View style={styles.badgeSoon}>
              <Text style={styles.badgeSoonText}>EM BREVE</Text>
            </View>
          </View>
          <Text style={styles.cardDesc}>
            Lembretes para registrar despesas e resumo semanal de produtividade.
          </Text>
        </View>

        {/* Rodapé Versão */}
        <View style={styles.versionFooter}>
          <Text style={styles.versionText}>Gestor Motorista v1.0.0</Text>
          <Text style={styles.versionSubtext}>Build 2026.1 • Offline First Engine</Text>
        </View>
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
  shortcutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    fontSize: 17,
    fontWeight: 'bold',
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoBox: {
    marginTop: 12,
    backgroundColor: colors.accentBlue + '15',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.accentBlue + '30',
  },
  infoText: {
    color: colors.accentBlue,
    fontSize: 12,
  },
  infoTextBold: {
    fontWeight: 'bold',
    color: colors.text,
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
    marginBottom: 20,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: 'bold',
  },
  versionFooter: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  versionText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  versionSubtext: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 2,
  },
});
