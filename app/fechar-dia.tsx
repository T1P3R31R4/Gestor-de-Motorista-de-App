import BaseModal from '@/components/BaseModal';
import RouteSummaryModal from '@/components/RouteSummaryModal';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
  closeShiftWithRides,
  getMaxFuelKmInRange,
  getOpenShiftId,
  getShiftById,
  getShiftTimeRange,
  getWorkedHoursToday,
} from '@/database/services';
import { measuredRouteDistanceKm, readWorkShiftRoute, workShiftRoute, type RouteMapPoint } from '@/utils/trackingRoute';
import { locationTrackingService } from '@/utils/locationTracking';
import { logger } from '@/utils/logger';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface Ganho {
  id: string;
  plataforma: string;
  valor: string;
  quantidade: string;
}

const PLATAFORMAS = ['Uber', '99', 'Indriver', 'Particular', 'Outros'];

const formatHoursToHuman = (totalHours: number): string => {
  if (!Number.isFinite(totalHours) || totalHours <= 0) return '0h 00m';
  const h = Math.floor(totalHours);
  const m = Math.round((totalHours - h) * 60);
  return `${h}h ${m.toString().padStart(2, '0')}m`;
};

export default function FecharDiaScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { turnoAbertoId, atualizarDados } = useData();

  const [activity, setActivity] = useState<string | null>(null);
  const [kmInicial, setKmInicial] = useState<number>(0);
  const [kmFinal, setKmFinal] = useState('');
  const [ganhos, setGanhos] = useState<Ganho[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [activeShiftId, setActiveShiftId] = useState<number | null>(null);

  // Rastreamento GPS e Modal de Resumo com Mapa
  const [routeModalVisible, setRouteModalVisible] = useState(false);
  const [routePoints, setRoutePoints] = useState<RouteMapPoint[]>([]);
  const [trackedDistanceKm, setTrackedDistanceKm] = useState(0);

  useEffect(() => {
    setActiveShiftId(turnoAbertoId);
  }, [turnoAbertoId]);

  useEffect(() => {
    async function carregarDadosTurno() {
      const shiftId = activeShiftId ?? (await resolveShiftId());
      if (shiftId === null) return;
      const shift = await getShiftById(shiftId);
      const startKm = shift?.start_km ?? null;
      setActivity(shift?.work_activity ?? null);
      if (startKm !== null) setKmInicial(startKm);

      // Carrega pontos do serviço em execução, da última viagem finalizada ou do banco
      const tracking = locationTrackingService.getState();
      const lastTrip = locationTrackingService.getLastFinishedTrip();
      const live = tracking.shiftId === shiftId ? tracking.points : [];
      const last = lastTrip?.shiftId === shiftId ? lastTrip.points : [];
      const pointsToUse = live.length ? workShiftRoute(live)
        : last.length ? workShiftRoute(last) : readWorkShiftRoute(shift?.route_polyline);
      const dist = measuredRouteDistanceKm(pointsToUse, true);

      setRoutePoints(pointsToUse);
      setTrackedDistanceKm(dist);

      const effectiveStartKm = startKm ?? 0;
      const suggested = Math.round(effectiveStartKm + dist);
      setKmFinal(String(suggested));

      // Se houver pontos ou distância rastreada, abre o resumo com mapa automaticamente
      if (pointsToUse.length > 0 || dist > 0.1) {
        setRouteModalVisible(true);
      }
    }
    carregarDadosTurno();
  }, [activeShiftId]);

  const resolveShiftId = async (): Promise<number | null> => {
    if (activeShiftId !== null) {
      return activeShiftId;
    }

    const dbShiftId = await getOpenShiftId();
    if (dbShiftId !== null) {
      setActiveShiftId(dbShiftId);
    }
    return dbShiftId;
  };

  const adicionarGanho = (plataforma: string) => {
    setGanhos([...ganhos, { id: Date.now().toString(), plataforma, valor: '', quantidade: '' }]);
    setModalVisible(false);
  };

  const atualizarGanho = (id: string, campo: 'valor' | 'quantidade', texto: string) => {
    const novosGanhos = ganhos.map(g => g.id === id ? { ...g, [campo]: texto } : g);
    setGanhos(novosGanhos);
  };

  const removerGanho = (id: string) => {
    setGanhos(ganhos.filter(g => g.id !== id));
  };

  const totalFaturado = ganhos.reduce((acc, curr) => acc + parseMoney(curr.valor), 0);
  const totalViagens = ganhos.reduce((acc, curr) => acc + (parseInt(curr.quantidade) || 0), 0);

  const getRodagem = () => {
    const final = parseInt(kmFinal);
    if (!final || final <= kmInicial) return 0;
    return final - kmInicial;
  };

  const handleFinalizar = async () => {
    if (!kmFinal) return Alert.alert("Erro", "Informe a quilometragem final.");

    const kmFinalNum = parseInt(kmFinal, 10);
    if (!Number.isFinite(kmFinalNum) || kmFinalNum <= 0) {
      return Alert.alert("Erro", "Quilometragem final invalida. Informe um numero maior que zero.");
    }

    if (kmFinalNum < kmInicial) return Alert.alert("Erro", "Km final menor que inicial.");

    const temErro = ganhos.some(g => (g.valor && !g.quantidade) || (!g.valor && g.quantidade));
    if (temErro) return Alert.alert("Atenção", "Preencha o valor E a quantidade de viagens para cada app.");

    const quantidadeInvalida = ganhos.some((g) => {
      const valor = parseMoney(g.valor);
      if (valor <= 0) return false;
      const qtd = parseInt(g.quantidade, 10);
      return !Number.isFinite(qtd) || qtd <= 0;
    });
    if (quantidadeInvalida) {
      return Alert.alert("Atenção", "A quantidade de viagens deve ser um número inteiro maior que zero.");
    }

    const shiftId = await resolveShiftId();
    if (shiftId === null) {
      Alert.alert(
        "Sem turno aberto",
        "Não há turno em andamento. Inicie um turno antes de fechar o dia.",
        [{ text: "OK", onPress: () => router.replace("/") }]
      );
      return;
    }

    if (ganhos.length === 0) {
      Alert.alert("Confirmação", "Nenhum ganho lançado. Dia zerado?", [
        { text: "Cancelar", style: "cancel" },
        { text: "Confirmar", onPress: () => { void salvarNoBanco(shiftId); } }
      ]);
      return;
    }
    await salvarNoBanco(shiftId);
  };

  const salvarNoBanco = async (shiftId: number) => {
    let stoppedHere = false;
    setSalvando(true);
    try {
      const dataHoraFim = new Date().toISOString();
      const timeRange = await getShiftTimeRange(shiftId);

      const kmFinalNum = parseInt(kmFinal, 10);
      if (!Number.isFinite(kmFinalNum) || kmFinalNum <= 0) {
        throw new Error('Quilometragem final invalida.');
      }

      if (timeRange?.start_time) {
        const maxFuelKmNoTurno = await getMaxFuelKmInRange(timeRange.start_time, dataHoraFim);
        if (maxFuelKmNoTurno !== null && kmFinalNum < maxFuelKmNoTurno) {
          Alert.alert(
            'Erro de quilometragem',
            `Km final (${kmFinalNum}) menor que o abastecimento registrado no turno (${maxFuelKmNoTurno}). Corrija para continuar.`
          );
          return;
        }
      }

      const ridesPayload = ganhos
        .map((ganho) => ({
          platform: ganho.plataforma,
          amount: parseMoney(ganho.valor),
          rideCount: parseInt(ganho.quantidade, 10),
        }))
        .filter((ride) => ride.amount > 0 && Number.isFinite(ride.rideCount) && ride.rideCount > 0);

      const tracking = locationTrackingService.getState();
      const finished = tracking.isTracking && tracking.shiftId === shiftId
        ? await locationTrackingService.stopTracking() : null;
      stoppedHere = finished !== null;
      const saved = await getShiftById(shiftId);
      const stored = readWorkShiftRoute(saved?.route_polyline);
      const cleanRoutePoints = finished?.points.length ? workShiftRoute(finished.points)
        : stored.length ? stored : routePoints;
      const routeJson = cleanRoutePoints.length > 0 ? JSON.stringify(cleanRoutePoints) : undefined;

      await closeShiftWithRides(
        shiftId,
        dataHoraFim,
        kmFinalNum,
        ridesPayload,
        routeJson
      );

      await atualizarDados();
      const horasTrabalhadas = timeRange?.start_time
        ? Math.max((new Date(dataHoraFim).getTime() - new Date(timeRange.start_time).getTime()) / 36e5, 0)
        : 0;
      const faturamentoHora = horasTrabalhadas > 0 ? totalFaturado / horasTrabalhadas : totalFaturado;
      const horasHoje = await getWorkedHoursToday();
      const horasHojeExcesso = Math.max(horasHoje - 12, 0);

      Alert.alert("Sucesso! 🏆",
        `Faturamento: R$ ${totalFaturado.toFixed(2)}\nViagens: ${totalViagens}\nRodagem: ${getRodagem()} Km\nHoras neste turno: ${formatHoursToHuman(horasTrabalhadas)}\nHoras trabalhadas hoje: ${formatHoursToHuman(horasHoje)}\n${horasHojeExcesso > 0 ? `Carga excessiva hoje: +${formatHoursToHuman(horasHojeExcesso)} acima de 12h.` : 'Dentro do limite recomendado de 12h por dia.'}\nReceita/hora: R$ ${faturamentoHora.toFixed(2)}`,
        [{ text: "OK", onPress: () => router.back() }]
      );

    } catch (error) {
      if (stoppedHere) {
        try {
          const shift = await getShiftById(shiftId);
          const last = locationTrackingService.getLastFinishedTrip();
          if (shift && !shift.end_time && last?.shiftId === shiftId) {
            await locationTrackingService.startTracking(shiftId, shift.start_km, last.points, 'work_shift');
          }
        } catch (resumeError) {
          logger.warn({ context: 'FecharDia', message: 'Falha ao retomar GPS após erro de fechamento.', error: resumeError });
        }
      }
      logger.error({ context: 'FecharDia.salvarNoBanco', message: 'Falha ao fechar turno.', error });
      Alert.alert("Erro", "Falha ao salvar dados.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          <Text style={styles.title}>Fechar Caixa</Text>
          {activity && <Text style={styles.subtitle}>Atividade do turno: {activity}</Text>}
          <Text style={styles.subtitle}>Insira os ganhos e corridas por App</Text>
        </View>

        <View style={styles.card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Text style={styles.sectionTitle}>🚗 Rodagem</Text>
            <TouchableOpacity
              style={styles.mapReviewButton}
              onPress={() => setRouteModalVisible(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="map-outline" size={16} color={colors.primary} style={{ marginRight: 4 }} />
              <Text style={styles.mapReviewButtonText}>
                {routePoints.length > 0 ? `Ver Rota (+${trackedDistanceKm.toFixed(1)} km)` : 'Conferir no Mapa'}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.rowInput}>
            <View style={styles.flex1}>
              <Text style={styles.labelSmall}>Início</Text>
              <Text style={styles.staticValue}>{kmInicial.toLocaleString('pt-BR')} km</Text>
            </View>
            <View style={styles.flex1}>
              <Text style={styles.labelSmall}>Final (Hodômetro)</Text>
              <TextInput
                style={styles.inputKm}
                value={kmFinal}
                onChangeText={setKmFinal}
                keyboardType="numeric"
                placeholder="00000"
                placeholderTextColor={colors.muted}
              />
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
            <Text style={styles.resultText}>Total: {getRodagem()} Km</Text>
            {trackedDistanceKm > 0 && (
              <Text style={[styles.resultText, { color: colors.primary, fontWeight: 'bold' }]}>
                GPS: +{trackedDistanceKm.toFixed(1)} Km
              </Text>
            )}
          </View>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { marginTop: 10 }]}>💰 Entradas por App</Text>

          {ganhos.map((ganho) => (
            <View key={ganho.id} style={styles.ganhoItem}>
              <View style={styles.rowHeaderApp}>
                <View style={styles.ganhoIcon}>
                  <Text style={styles.ganhoIconText}>{ganho.plataforma[0]}</Text>
                </View>
                <Text style={styles.ganhoLabel}>{ganho.plataforma}</Text>
                <TouchableOpacity onPress={() => removerGanho(ganho.id)}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </TouchableOpacity>
              </View>

              <View style={styles.rowInputsApp}>
                <View style={styles.inputWrapper}>
                  <Text style={styles.inputLabel}>Valor (R$)</Text>
                  <TextInput
                    style={styles.inputValor}
                    value={ganho.valor}
                    onChangeText={(t) => atualizarGanho(ganho.id, 'valor', t)}
                    keyboardType="numeric"
                    placeholder="0,00"
                    placeholderTextColor={colors.muted}
                  />
                </View>

                <View style={styles.inputWrapper}>
                  <Text style={styles.inputLabel}>Qtd. Viagens</Text>
                  <TextInput
                    style={styles.inputQtd}
                    value={ganho.quantidade}
                    onChangeText={(t) => atualizarGanho(ganho.id, 'quantidade', t)}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                  />
                </View>
              </View>
            </View>
          ))}

          <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
            <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
            <Text style={styles.addButtonText}>Adicionar Receita</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.totalBox}>
          <View style={styles.rowTotal}>
            <Text style={styles.totalLabel}>Total: </Text>
            <Text style={styles.totalValue}>R$ {totalFaturado.toFixed(2)}</Text>
          </View>
          <Text style={styles.subTotalLabel}>{totalViagens} corridas realizadas</Text>
        </View>

        <TouchableOpacity
          style={[styles.finishButton, salvando && { opacity: 0.7 }]}
          onPress={handleFinalizar}
          disabled={salvando}
        >
          <Text style={styles.finishButtonText}>{salvando ? "FECHANDO..." : "ENCERRAR DIA"}</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>

      <BaseModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Escolha a Plataforma"
      >
        {PLATAFORMAS.map(p => (
          <TouchableOpacity key={p} style={styles.modalItem} onPress={() => adicionarGanho(p)}>
            <Text style={styles.modalItemText}>{p}</Text>
          </TouchableOpacity>
        ))}
      </BaseModal>

      <RouteSummaryModal
        visible={routeModalVisible}
        onClose={() => setRouteModalVisible(false)}
        onConfirm={(confirmedKm) => {
          setKmFinal(String(confirmedKm));
          setRouteModalVisible(false);
        }}
        kmInicial={kmInicial}
        distanciaGpsKm={trackedDistanceKm}
        routeCoordinates={routePoints}
        title="Conferir Trajeto e Km Final"
        confirmText="Confirmar Km e Continuar"
      />

      <View style={styles.spacer} />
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
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  sectionTitle: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 15,
    marginBottom: 20,
  },
  mapReviewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary + '1A',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary + '4D',
  },
  mapReviewButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: 'bold',
  },
  flex1: {
    flex: 1,
  },
  rowInput: {
    flexDirection: 'row',
    gap: 15,
  },
  labelSmall: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 5,
  },
  staticValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: 'bold',
    paddingTop: 10,
  },
  inputKm: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 8,
    padding: 10,
    fontSize: 20,
    fontWeight: 'bold',
    borderWidth: 1,
    borderColor: colors.border,
  },
  resultText: {
    color: colors.textSecondary,
    fontSize: 14,
    marginTop: 10,
    textAlign: 'right',
  },
  ganhoItem: {
    backgroundColor: colors.surface,
    padding: 15,
    borderRadius: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  rowHeaderApp: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    justifyContent: 'space-between',
  },
  ganhoIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.inputBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  ganhoIconText: {
    color: colors.text,
    fontWeight: 'bold',
  },
  ganhoLabel: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
  },
  rowInputsApp: {
    flexDirection: 'row',
    gap: 15,
  },
  inputWrapper: {
    flex: 1,
  },
  inputLabel: {
    color: colors.mutedLight,
    fontSize: 12,
    marginBottom: 4,
  },
  inputValor: {
    backgroundColor: colors.surfaceElevated,
    color: colors.primary,
    borderRadius: 8,
    padding: 10,
    fontSize: 18,
    fontWeight: 'bold',
    borderWidth: 1,
    borderColor: colors.border,
    textAlign: 'center',
  },
  inputQtd: {
    backgroundColor: colors.surfaceElevated,
    color: colors.text,
    borderRadius: 8,
    padding: 10,
    fontSize: 18,
    fontWeight: 'bold',
    borderWidth: 1,
    borderColor: colors.border,
    textAlign: 'center',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    borderStyle: 'dashed',
    marginTop: 5,
  },
  addButtonText: {
    color: colors.primary,
    marginLeft: 10,
    fontSize: 16,
  },
  totalBox: {
    marginTop: 30,
    alignItems: 'center',
    padding: 20,
    backgroundColor: colors.surface,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  rowTotal: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  totalLabel: {
    color: colors.textSecondary,
    fontSize: 16,
  },
  totalValue: {
    color: colors.primary,
    fontSize: 32,
    fontWeight: 'bold',
  },
  subTotalLabel: {
    color: colors.text,
    marginTop: 5,
    fontSize: 14,
  },
  finishButton: {
    backgroundColor: colors.danger,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  finishButtonText: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  modalItem: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  modalItemText: {
    color: colors.text,
    fontSize: 18,
  },
  spacer: {
    height: 100,
  },
});