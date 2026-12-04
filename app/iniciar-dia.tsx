import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { profileActivities, WORK_ACTIVITIES_KEY } from '@/utils/workActivities';
import { getAllSettings, insertShift } from '@/database/services';
import { locationTrackingService } from '@/utils/locationTracking';
import { logger } from '@/utils/logger';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function IniciarDiaScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { dados, atualizarDados, veiculoAtivo, listaVeiculos } = useData();

  const [salvando, setSalvando] = useState(false);

  const [activities, setActivities] = useState<string[]>([]);
  const [activity, setActivity] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoadError(false);
    getAllSettings().then((settings) => {
      if (!active) return;
      const names = profileActivities(settings[WORK_ACTIVITIES_KEY], listaVeiculos);
      setActivities(names);
      setActivity((previous) => names.includes(previous) ? previous : '');
    }).catch(() => {
      if (active) { setActivities([]); setActivity(''); setLoadError(true); }
    });
    return () => { active = false; };
  }, [listaVeiculos, reload]);

  const [kmInicial, setKmInicial] = useState('');
  const [horario, setHorario] = useState(new Date().toLocaleTimeString().slice(0, 5));

  useEffect(() => {
    setKmInicial(dados.kmAtual.toString());
  }, [dados.kmAtual]);

  const handleIniciar = async () => {
    if (!kmInicial) {
      Alert.alert("Erro", "Por favor, confirme a quilometragem.");
      return;
    }

    const kmInicialNum = parseInt(kmInicial, 10);
    if (!Number.isFinite(kmInicialNum) || kmInicialNum <= 0) {
      Alert.alert("Erro", "Quilometragem inicial inválida. Informe um valor numérico maior que zero.");
      return;
    }

    if (kmInicialNum < dados.kmAtual) {
      Alert.alert("Erro", "A quilometragem inicial não pode ser menor que a última quilometragem registrada.");
      return;
    }

    setSalvando(true);

    try {
      const dataHoraAtual = new Date().toISOString();
      if (!veiculoAtivo || veiculoAtivo.car_function !== 'trabalho') {
        Alert.alert('Selecione um veículo de trabalho na garagem.');
        return;
      }
      const shiftId = await insertShift(dataHoraAtual, kmInicialNum, veiculoAtivo.id, {
        workActivity: activity || undefined,
      });
      logger.info({ context: 'IniciarDia.handleIniciar', message: 'Turno iniciado com sucesso.', extra: { shiftId } });

      try {
        await locationTrackingService.startTracking(shiftId, kmInicialNum, [], 'work_shift');
      } catch (locErr) {
        logger.warn({ context: 'IniciarDia.handleIniciar', message: 'Não foi possível iniciar rastreamento GPS imediato', error: locErr });
      }

      await atualizarDados();

      Alert.alert("Sucesso", "Dia iniciado! Boa rodagem 🚗", [
        {
          text: "OK",
          onPress: () => router.back()
        }
      ]);

    } catch (error) {
      logger.error({ context: 'IniciarDia.handleIniciar', message: 'Falha ao iniciar turno.', error });
      if (error instanceof Error && error.message.toLowerCase().includes('turno aberto')) {
        Alert.alert('Turno em andamento', 'Ja existe um turno aberto. Feche o turno atual antes de iniciar outro.');
        return;
      }
      const detalhe = error instanceof Error ? error.message : 'Erro desconhecido.';
      Alert.alert('Erro', `Falha ao salvar no banco de dados.\n\nDetalhe: ${detalhe}`);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
      <View style={styles.header}>
        <Text style={styles.title}>Iniciar Rodagem</Text>
        <Text style={styles.subtitle}>Confira os dados antes de sair</Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.label}>Hodômetro Inicial (Km)</Text>
        <TextInput
          style={styles.input}
          value={kmInicial}
          onChangeText={setKmInicial}
          keyboardType="numeric"
          placeholderTextColor={colors.muted}
        />

        {activities.length > 0 && (
          <View>
            <Text style={styles.label}>Atividade deste turno (opcional)</Text>
            {['', ...activities].map((name) => (
              <TouchableOpacity
                key={name}
                accessibilityRole="radio"
                accessibilityState={{ checked: activity === name }}
                onPress={() => setActivity(name)}
                style={[styles.choice, activity === name && { borderColor: colors.primary }]}
              >
                <Text style={{ color: colors.text }}>{activity === name ? '● ' : '○ '}{name || 'Sem atividade informada'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {loadError && (
          <TouchableOpacity accessibilityRole="button" onPress={() => setReload((n) => n + 1)}>
            <Text style={styles.label}>Falha ao carregar atividades. Tentar novamente</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.label}>Horário de Início</Text>
        <TextInput
          style={styles.input}
          value={horario}
          onChangeText={setHorario}
          placeholder="00:00"
          placeholderTextColor={colors.muted}
          editable={false}
        />

        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            💡 O último fechamento foi com {dados.kmAtual} Km.
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.button, salvando && { opacity: 0.7 }]}
        onPress={handleIniciar}
        disabled={salvando}
      >
        <Text style={styles.buttonText}>
          {salvando ? "SALVANDO..." : "CONFIRMAR SAÍDA"}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()}>
        <Text style={styles.cancelText}>Cancelar</Text>
      </TouchableOpacity>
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
    marginTop: 5,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 20,
    marginBottom: 30,
  },
  label: {
    color: colors.text,
    marginBottom: 8,
    fontSize: 14,
    fontWeight: '600',
  },
  choice: {
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
  },
  input: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 8,
    padding: 15,
    marginBottom: 20,
    fontSize: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoBox: {
    backgroundColor: colors.primary + '20',
    padding: 10,
    borderRadius: 8,
  },
  infoText: {
    color: colors.primary,
    fontSize: 12,
  },
  button: {
    backgroundColor: colors.primary,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 15,
  },
  buttonText: { color: colors.textOnPrimary, fontSize: 18, fontWeight: 'bold' },
  cancelButton: {
    alignItems: 'center',
    padding: 10,
  },
  cancelText: {
    color: colors.textSecondary,
    fontSize: 16,
  },
});