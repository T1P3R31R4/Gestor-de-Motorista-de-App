import { colors } from '@/constants/AppColors';
import {
    getMaintenanceReminders,
    importDatabaseBackup,
    saveOnboardingAndStart,
} from '@/database/services';
import { logger } from '@/utils/logger';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Alert,
    Animated,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

interface OnboardingProps {
  onComplete: () => void;
}

type LembreteManutencao = { id: number; title: string; last_km: number; interval_km: number; notes: string };

const TOTAL_STEPS = 5;

export default function OnboardingScreen({ onComplete }: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);

  const [nome, setNome] = useState('');
  const [meta, setMeta] = useState('4000');
  const [modelo, setModelo] = useState('');
  const [placa, setPlaca] = useState('');
  const [ano, setAno] = useState('');
  const [kmAtual, setKmAtual] = useState('');
  const [consumo, setConsumo] = useState('10');

  const [lembretes, setLembretes] = useState<LembreteManutencao[]>([]);
  const [oleoKm, setOleoKm] = useState('');
  const [pneusKm, setPneusKm] = useState('');
  const [correiaKm, setCorreiaKm] = useState('');

  const [restoreMode, setRestoreMode] = useState(false);
  const [backupJson, setBackupJson] = useState('');
  const successScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await getMaintenanceReminders();
        if (!cancelled) {
          setLembretes(rows);
        }
      } catch (error) {
        logger.error({ context: 'Onboarding.loadMaintenanceReminders', message: 'Falha ao carregar lembretes no onboarding.', error });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (step !== 4) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(successScale, { toValue: 1.06, duration: 600, useNativeDriver: true }),
        Animated.timing(successScale, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [step, successScale]);

  const progress = useMemo(() => ((step + 1) / TOTAL_STEPS) * 100, [step]);

  const goNext = () => {
    if (step === 1) {
      const metaNum = parseMoney(meta, 0);
      if (!Number.isFinite(metaNum) || metaNum <= 0) {
        Alert.alert('Erro', 'Informe uma meta mensal válida, maior que zero.');
        return;
      }
    }

    if (step === 2) {
      const kmNum = parseInt(kmAtual, 10);
      if (!Number.isFinite(kmNum) || kmNum <= 0) {
        Alert.alert('Erro', 'Quilometragem atual obrigatória e deve ser maior que zero.');
        return;
      }

      const consumoNum = parseMoney(consumo, 0);
      if (!Number.isFinite(consumoNum) || consumoNum <= 0) {
        Alert.alert('Erro', 'Consumo estimado deve ser um valor numérico maior que zero.');
        return;
      }
    }

    setStep((s) => Math.min(s + 1, TOTAL_STEPS - 1));
  };
  const goPrev = () => setStep((s) => Math.max(s - 1, 0));

  const preencherNaoLembro = () => {
    const kmBase = parseInt(kmAtual, 10) || 0;
    if (kmBase <= 0) {
      Alert.alert('Atencao', 'Informe primeiro a quilometragem atual no passo anterior.');
      return;
    }

    const kmOleo = Math.max(0, kmBase + 1000 - 10000);
    const kmPneus = Math.max(0, kmBase + 1000 - 10000);
    const kmCorreia = Math.max(0, kmBase + 1000 - 50000);

    setOleoKm(String(kmOleo));
    setPneusKm(String(kmPneus));
    setCorreiaKm(String(kmCorreia));

    Alert.alert('Pronto', 'Vamos te avisar em aproximadamente 1.000 km para cada item.');
  };

  const handleRestore = async () => {
    if (!backupJson.trim()) {
      Alert.alert('Erro', 'Cole o JSON do backup para restaurar.');
      return;
    }

    setLoading(true);
    try {
      await importDatabaseBackup(backupJson.trim());
      Alert.alert('Sucesso', 'Backup restaurado com sucesso!');
      onComplete();
    } catch (error) {
      Alert.alert('Erro', error instanceof Error ? error.message : 'Falha ao restaurar backup.');
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreFromFile = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (picked.canceled || !picked.assets?.length) {
        return;
      }

      const file = picked.assets[0];
      const content = await FileSystem.readAsStringAsync(file.uri, { encoding: 'utf8' });
      setBackupJson(content);

      Alert.alert(
        'Arquivo carregado',
        `Backup selecionado: ${file.name ?? 'arquivo.json'}. Deseja restaurar agora?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Restaurar',
            onPress: async () => {
              setLoading(true);
              try {
                await importDatabaseBackup(content);
                Alert.alert('Sucesso', 'Backup restaurado com sucesso!');
                onComplete();
              } catch (error) {
                Alert.alert('Erro', error instanceof Error ? error.message : 'Falha ao restaurar backup.');
              } finally {
                setLoading(false);
              }
            },
          },
        ]
      );
    } catch (error) {
      Alert.alert('Erro', error instanceof Error ? error.message : 'Falha ao selecionar arquivo.');
    }
  };

  const handleFinalizar = async () => {
    const kmNum = parseInt(kmAtual, 10);
    const consumoNum = parseMoney(consumo, 10);
    const metaNum = parseMoney(meta, 4000);

    if (!Number.isFinite(kmNum) || kmNum <= 0) {
      Alert.alert('Erro', 'Quilometragem atual obrigatoria e deve ser maior que zero.');
      setStep(2);
      return;
    }

    if (!Number.isFinite(metaNum) || metaNum <= 0) {
      Alert.alert('Erro', 'Meta mensal invalida.');
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      const manutencao: { id: number; lastKm: number; intervalKm: number; notes: string }[] = [];
      const oleo = lembretes.find((l) => l.title.toLowerCase().includes('oleo'));
      const pneus = lembretes.find((l) => l.title.includes('Pneu'));
      const correia = lembretes.find((l) => l.title.includes('Correia'));

      if (oleo && oleoKm) manutencao.push({ id: oleo.id, lastKm: parseInt(oleoKm, 10) || 0, intervalKm: oleo.interval_km, notes: oleo.notes || '' });
      if (pneus && pneusKm) manutencao.push({ id: pneus.id, lastKm: parseInt(pneusKm, 10) || 0, intervalKm: pneus.interval_km, notes: pneus.notes || '' });
      if (correia && correiaKm) manutencao.push({ id: correia.id, lastKm: parseInt(correiaKm, 10) || 0, intervalKm: correia.interval_km, notes: correia.notes || '' });

      await saveOnboardingAndStart({
        driverName: nome || undefined,
        metaMensal: metaNum,
        carModel: modelo || undefined,
        carPlate: placa || undefined,
        carYear: ano || undefined,
        kmAtual: kmNum,
        consumoEstimado: consumoNum,
        manutencao: manutencao.length ? manutencao : undefined,
      });

      onComplete();
    } catch (error) {
      Alert.alert('Erro', 'Nao foi possivel concluir a configuracao inicial.');
      logger.error({ context: 'Onboarding.handleFinalizar', message: 'Falha ao concluir onboarding.', error });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.kicker}>Gestor Motorista PRO</Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.progressText}>Passo {step + 1} de {TOTAL_STEPS}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 0 && (
          <View>
            <Ionicons name="car-sport" size={56} color={colors.primary} style={styles.heroIcon} />
            <Text style={styles.title}>Boas-vindas ao Nivel PRO</Text>
            <Text style={styles.subtitle}>Chega de rodar no escuro. A partir de hoje, seu carro e uma empresa e voce e o diretor.</Text>

            <TouchableOpacity style={styles.secondaryButton} onPress={() => setRestoreMode((v) => !v)}>
              <Text style={styles.secondaryButtonText}>{restoreMode ? 'Fechar restauracao' : 'Ja tem uma conta? Restaurar Backup'}</Text>
            </TouchableOpacity>

            {restoreMode && (
              <View style={styles.restoreBox}>
                <Text style={styles.label}>Cole o JSON do backup</Text>
                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  value={backupJson}
                  onChangeText={setBackupJson}
                  multiline
                  placeholder="Cole aqui o JSON completo do backup"
                  placeholderTextColor={colors.muted}
                />
                <TouchableOpacity style={styles.actionButton} onPress={handleRestore} disabled={loading}>
                  <Text style={styles.actionButtonText}>{loading ? 'RESTAURANDO...' : 'RESTAURAR AGORA'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryButton} onPress={handleRestoreFromFile} disabled={loading}>
                  <Text style={styles.secondaryButtonText}>Selecionar arquivo .json</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {step === 1 && (
          <View>
            <Text style={styles.title}>Motorista e Meta</Text>
            <Text style={styles.label}>Nome ou apelido</Text>
            <TextInput style={styles.input} value={nome} onChangeText={setNome} placeholder="Ex: Tiago" placeholderTextColor={colors.muted} />

            <Text style={styles.label}>Meta de faturamento mensal (R$)</Text>
            <TextInput style={styles.input} value={meta} onChangeText={setMeta} keyboardType="numeric" placeholder="4000" placeholderTextColor={colors.muted} />
            <Text style={styles.hint}>Sugestao inicial: R$ 4.000</Text>
          </View>
        )}

        {step === 2 && (
          <View>
            <Text style={styles.title}>A Maquina (Veiculo)</Text>
            <Text style={styles.label}>Modelo do carro</Text>
            <TextInput style={styles.input} value={modelo} onChangeText={setModelo} placeholder="Ex: Onix 1.0" placeholderTextColor={colors.muted} />

            <Text style={styles.label}>Placa (opcional)</Text>
            <TextInput style={styles.input} value={placa} onChangeText={(t) => setPlaca(t.toUpperCase())} maxLength={8} placeholder="ABC-1234" placeholderTextColor={colors.muted} />

            <Text style={styles.label}>Ano (opcional)</Text>
            <TextInput style={styles.input} value={ano} onChangeText={setAno} keyboardType="numeric" maxLength={4} placeholder="2023" placeholderTextColor={colors.muted} />

            <Text style={styles.label}>Quilometragem atual (obrigatorio)</Text>
            <TextInput style={styles.input} value={kmAtual} onChangeText={setKmAtual} keyboardType="numeric" placeholder="Ex: 45000" placeholderTextColor={colors.muted} />

            <Text style={styles.label}>Consumo medio estimado (Km/L)</Text>
            <TextInput style={styles.input} value={consumo} onChangeText={setConsumo} keyboardType="numeric" placeholder="10" placeholderTextColor={colors.muted} />
            <Text style={styles.hint}>Nao se preocupe: o app passa para o consumo real apos seus abastecimentos.</Text>
          </View>
        )}

        {step === 3 && (
          <View>
            <Text style={styles.title}>Raio-X da Manutencao</Text>
            <Text style={styles.label}>Km da ultima troca de oleo</Text>
            <TextInput style={styles.input} value={oleoKm} onChangeText={setOleoKm} keyboardType="numeric" placeholder="Ex: 40000" placeholderTextColor={colors.muted} />

            <Text style={styles.label}>Km do ultimo rodizio de pneus</Text>
            <TextInput style={styles.input} value={pneusKm} onChangeText={setPneusKm} keyboardType="numeric" placeholder="Ex: 38000" placeholderTextColor={colors.muted} />

            <Text style={styles.label}>Km da ultima troca da correia dentada</Text>
            <TextInput style={styles.input} value={correiaKm} onChangeText={setCorreiaKm} keyboardType="numeric" placeholder="Ex: 20000" placeholderTextColor={colors.muted} />

            <TouchableOpacity style={styles.secondaryButton} onPress={preencherNaoLembro}>
              <Text style={styles.secondaryButtonText}>Nao lembro, avisar em 1.000 km</Text>
            </TouchableOpacity>
          </View>
        )}

        {step === 4 && (
          <View>
            <Animated.View style={[styles.heroIcon, { transform: [{ scale: successScale }] }]}>
              <Ionicons name="checkmark-circle" size={70} color={colors.primary} />
            </Animated.View>
            <Text style={styles.title}>Tudo Pronto!</Text>
            <Text style={styles.subtitle}>Seu ambiente foi preparado. Daqui pra frente, voce so registra e o app faz as contas.</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {step > 0 && (
          <TouchableOpacity style={styles.navGhost} onPress={goPrev} disabled={loading}>
            <Text style={styles.navGhostText}>Voltar</Text>
          </TouchableOpacity>
        )}

        {step < TOTAL_STEPS - 1 ? (
          <TouchableOpacity style={styles.navPrimary} onPress={goNext} disabled={loading}>
            <Text style={styles.navPrimaryText}>Continuar</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.navPrimary} onPress={handleFinalizar} disabled={loading}>
            <Text style={styles.navPrimaryText}>{loading ? 'FINALIZANDO...' : 'IR PARA O PAINEL'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 52,
    paddingBottom: 10,
  },
  kicker: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },
  progressTrack: {
    height: 6,
    backgroundColor: colors.inputBackground,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    backgroundColor: colors.primary,
    borderRadius: 999,
  },
  progressText: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 6,
  },
  content: {
    padding: 24,
    paddingBottom: 12,
  },
  heroIcon: {
    marginBottom: 14,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 18,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 14,
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 13,
    fontSize: 16,
  },
  inputMultiline: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  hint: {
    color: colors.warning,
    fontSize: 12,
    marginTop: 8,
  },
  restoreBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.surface,
    gap: 8,
  },
  actionButton: {
    backgroundColor: colors.primary,
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionButtonText: {
    color: colors.textOnPrimary,
    fontWeight: 'bold',
  },
  secondaryButton: {
    marginTop: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.warning,
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.warning,
    fontWeight: 'bold',
  },
  footer: {
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  navGhost: {
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  navGhostText: {
    color: colors.textSecondary,
    fontWeight: 'bold',
  },
  navPrimary: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  navPrimaryText: {
    color: colors.textOnPrimary,
    fontWeight: 'bold',
    fontSize: 16,
  },
});

