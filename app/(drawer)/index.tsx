import { consumptionUnit } from '@/utils/vehicleEnergy';
import DashboardCard from '@/components/DashboardCard';
import PendingShiftsAlert from '@/components/PendingShiftsAlert';
import { measuredRouteDistanceKm, readWorkShiftRoute, workShiftRoute, type RouteMapPoint } from '@/utils/trackingRoute';
import RouteSummaryModal from '@/components/RouteSummaryModal';
import { colors } from '@/constants/AppColors';
import { canResumeManually } from '@/utils/trackingSession';
import { useData } from '@/contexts/DataContext';
import {
  completePasseioShift,
  getMaintenanceReminders,
  getOpenShift,
  getGhostActiveShiftId,
  getShiftById,
  insertShift,
  MaintenanceReminder,
} from '@/database/services';
import { useLocationTracking } from '@/hooks/useLocationTracking';
import { locationTrackingService, LocationPoint } from '@/utils/locationTracking';
import { logger } from '@/utils/logger';
import { computeMaintenanceForecast } from '@/utils/maintenanceForecast';
import { requestCascadingTrackingPermissions } from '@/utils/trackingPermissions';
import { finishAutomaticTrip, startManualBackgroundTrackingService, stopManualBackgroundTrackingService, syncGhostTrackingState } from '@/utils/backgroundTracking';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const HORAS_DIA_LIMITE = 12;

function formatHoursToHuman(totalHours: number): string {
  if (!Number.isFinite(totalHours) || totalHours <= 0) return '0h 00m';
  const h = Math.floor(totalHours);
  const m = Math.round((totalHours - h) * 60);
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

// ============================================================
// Dashboard de PASSEIO (veículo particular)
// ============================================================
function DashboardPasseio() {
  const router = useRouter();
  const { dados, veiculoAtivo, atualizarDados, getCustoPorKm } = useData();
  const [alertasManutencao, setAlertasManutencao] = useState<MaintenanceReminder[]>([]);

  // Rastreamento Manual em Primeiro Plano (Passeio)
  const { isTracking, distanceKm, startKm: trackingStartKm, startTracking, stopTracking } = useLocationTracking();
  const [activeShiftPasseioId, setActiveShiftPasseioId] = useState<number | null>(null);
  const [automaticShiftId, setAutomaticShiftId] = useState<number | null>(null);
  const [pendingRefreshKey, setPendingRefreshKey] = useState(0);
  const refreshAutomaticTrip = useCallback(async () => {
    const active = await getGhostActiveShiftId().catch(() => null);
    setAutomaticShiftId(active);
  }, []);
  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshAutomaticTrip();
    });
    const received = Notifications.addNotificationReceivedListener((notification) => {
      if (notification.request.content.data?.type === 'ghost_trip_pending') void refreshAutomaticTrip();
    });
    return () => { subscription.remove(); received.remove(); };
  }, [refreshAutomaticTrip]);
  const [startModalVisible, setStartModalVisible] = useState(false);
  const [kmConfirmInput, setKmConfirmInput] = useState('');
  const [summaryModalVisible, setSummaryModalVisible] = useState(false);
  const [summaryKmInicial, setSummaryKmInicial] = useState(0);
  const [summaryDistanciaGps, setSummaryDistanciaGps] = useState(0);
  const [summaryCoordinates, setSummaryCoordinates] = useState<RouteMapPoint[]>([]);
  const [isSavingSummary, setIsSavingSummary] = useState(false);
  // Evita dupla finalização e reativação pelo useFocusEffect enquanto salva.
  const isFinalizingRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      void atualizarDados();
      void refreshAutomaticTrip();

      // Só verifica retomada se o modal de finalização NÃO estiver aberto
      if (veiculoAtivo?.id && !summaryModalVisible && !isFinalizingRef.current) {
        getOpenShift(veiculoAtivo.id, 'trip').then((openShift) => {
          if (isFinalizingRef.current) return;
          if (openShift && canResumeManually(openShift, 'trip') &&
              (openShift.car_function === 'passeio' || !openShift.car_function)) {
            setActiveShiftPasseioId(openShift.id);
            if (!locationTrackingService.getState().isTracking) {
              let existingPoints: LocationPoint[] = [];
              if (openShift.route_polyline) {
                try {
                  const parsed = JSON.parse(openShift.route_polyline);
                  if (Array.isArray(parsed)) existingPoints = parsed;
                } catch {}
              }
              void startTracking(openShift.id, openShift.start_km, existingPoints, 'manual_trip')
                .then(() => startManualBackgroundTrackingService(openShift.id))
                .catch((err) => logger.warn({ context: 'DashboardPasseio.resume', message: 'Não foi possível retomar segundo plano', error: err }));
            }
          } else if (!locationTrackingService.getState().isTracking) {
            setActiveShiftPasseioId(null);
          }
        }).catch(() => {});
      }

      getMaintenanceReminders(veiculoAtivo?.id)
        .then((reminders) => {
          const kmAtual = dados.kmAtual || veiculoAtivo?.km_atual || 0;
          const proximas = reminders.filter((r) => {
            const forecast = computeMaintenanceForecast({
              lastKm: r.last_km,
              intervalKm: r.interval_km,
              kmAtual,
              lastDate: r.last_date,
              intervalDays: r.interval_days ?? 0,
            });
            return (
              (forecast.remainingKm !== null && forecast.remainingKm <= 2000) ||
              (forecast.remainingDays !== null && forecast.remainingDays <= 30) ||
              forecast.status !== 'ok'
            );
          });
          setAlertasManutencao(proximas);
        })
        .catch(() => {});
    }, [atualizarDados, refreshAutomaticTrip, dados.kmAtual, veiculoAtivo?.id, summaryModalVisible])
  );

  const handleFinishAutomaticTrip = () => {
    if (!automaticShiftId) return;
    const currentId = automaticShiftId;
    Alert.alert(
      'Finalizar deslocamento automático?',
      'A viagem será salva como pendente para você conferir o veículo e a quilometragem.',
      [
        { text: 'Continuar gravando', style: 'cancel' },
        { text: 'Finalizar', onPress: () => {
          void (async () => {
            try {
              await finishAutomaticTrip(currentId, true);
              await refreshAutomaticTrip();
              setPendingRefreshKey((value) => value + 1);
              await atualizarDados();
            } catch (error) {
              logger.error({ context: 'DashboardPasseio.finishAuto', message: 'Não foi possível finalizar viagem automática.', error });
              Alert.alert('Erro', 'Não foi possível finalizar o deslocamento. Tente novamente.');
            }
          })();
        } },
      ],
    );
  };

  const handleIniciarDeslocamentoPrompt = () => {
    const currentKm = dados.kmAtual || veiculoAtivo?.km_atual || 0;
    setKmConfirmInput(String(currentKm));
    setStartModalVisible(true);
  };

  const handleConfirmarInicioDeslocamento = async () => {
    const kmNum = parseInt(kmConfirmInput, 10);
    if (!Number.isFinite(kmNum) || kmNum <= 0) {
      Alert.alert('Valor inválido', 'Digite uma quilometragem inicial numérica maior que zero.');
      return;
    }

    try {
      const existingAutomaticTrip = await getGhostActiveShiftId();
      if (existingAutomaticTrip) {
        Alert.alert(
          'Deslocamento automático ativo',
          'Já há uma viagem automática em andamento. Finalize-a antes de iniciar um deslocamento manual para evitar duplicação.'
        );
        return;
      }
      // Para percursos com tela bloqueada, não basta a permissão foreground.
      const perms = await requestCascadingTrackingPermissions({
        requireBackground: true,
        showRationaleAlert: true,
      });
      if (!perms.foregroundGranted || !perms.backgroundGranted) {
        Alert.alert('Localização em segundo plano necessária',
          'Autorize a localização "Permitir o tempo todo" para registrar a rota com a tela apagada.');
        return;
      }

      const shiftId = await insertShift(new Date().toISOString(), kmNum, veiculoAtivo?.id, {
        status: 'pending',
        carFunction: 'passeio',
        captureMode: 'manual',
        sessionKind: 'trip',
      });
      setActiveShiftPasseioId(shiftId);
      setStartModalVisible(false);
      // Mantém atualização na tela e persiste batches pelo serviço Android.
      await startTracking(shiftId, kmNum, [], 'manual_trip');
      try {
        await startManualBackgroundTrackingService(shiftId);
      } catch (backgroundError) {
        logger.error({ context: 'DashboardPasseio.start', message: 'GPS nativo não iniciou', error: backgroundError });
        Alert.alert('Atenção',
          'A viagem começou, mas o GPS em segundo plano não pôde ser ativado. Não bloqueie a tela até corrigirmos o problema.');
        return;
      }
      await atualizarDados();
      Alert.alert('Deslocamento iniciado!', 'Sua rota será gravada mesmo com a tela apagada.');
    } catch (error) {
      Alert.alert('Erro', error instanceof Error ? error.message : 'Falha ao iniciar deslocamento.');
    }
  };

  const handleFinalizarDeslocamento = async () => {
    if (isFinalizingRef.current) return;
    isFinalizingRef.current = true;
    logger.info({
      context: 'handleFinalizarDeslocamento',
      message: `Usuário solicitou finalizar deslocamento. Shift atual: ${activeShiftPasseioId}`,
    });

    try {
      // 1. Captura snapshot da gravação ANTES de resetar o serviço
      const snapshot = locationTrackingService.getState();
      let pointsToUse: RouteMapPoint[] = snapshot.points;
      let distToUse = snapshot.distanceKm;

      logger.info({
        context: 'handleFinalizarDeslocamento',
        message: `Snapshot em memória: ${pointsToUse.length} pontos, ${distToUse.toFixed(2)} km`,
      });

      // 2. Se a memória estiver sem pontos, tenta resgatar do SQLite pelo ID do shift
      const currentShiftId = activeShiftPasseioId || snapshot.shiftId;
      if (pointsToUse.length === 0 && currentShiftId) {
        try {
          logger.info({
            context: 'handleFinalizarDeslocamento',
            message: `Memória sem pontos. Buscando rota do shift #${currentShiftId} no SQLite...`,
          });
          const shift = await getShiftById(currentShiftId);
          if (shift?.route_polyline) {
            pointsToUse = readWorkShiftRoute(shift.route_polyline);
            if (pointsToUse.length) {
              distToUse = measuredRouteDistanceKm(pointsToUse, true);
              logger.info({
                context: 'handleFinalizarDeslocamento',
                message: `Resgatados ${pointsToUse.length} pontos válidos do SQLite.`,
              });
            }
          }
        } catch (dbErr) {
          logger.warn({
            context: 'handleFinalizarDeslocamento',
            message: 'Erro ao resgatar rota do SQLite',
            error: dbErr,
          });
        }
      }

      // 3. Encerra primeiro o serviço Android e depois consolida a rota
      // mesclando as amostras persistidas com o histórico em primeiro plano.
      await stopManualBackgroundTrackingService();
      const stopResult = await locationTrackingService.stopTracking();
      if (stopResult.points.length) pointsToUse = stopResult.points;
      distToUse = measuredRouteDistanceKm(pointsToUse, true);
      // Volta a monitorar viagens automáticas, se o usuário habilitou o recurso.
      void syncGhostTrackingState().catch((err) => logger.warn({
        context: 'DashboardPasseio.stop', message: 'Não foi possível retomar monitoramento automático', error: err,
      }));

      // Sanitiza lista final de coordenadas para o modal
      const sanitizedFinalCoords = workShiftRoute(pointsToUse);
      const currentStartKm = snapshot.startKm || dados.kmAtual || veiculoAtivo?.km_atual || 0;

      // 4. Define os estados do modal com garantia de dados limpos
      setSummaryKmInicial(currentStartKm);
      setSummaryDistanciaGps(Number.isFinite(distToUse) ? distToUse : 0);
      setSummaryCoordinates(sanitizedFinalCoords);

      logger.info({
        context: 'handleFinalizarDeslocamento',
        message: `Abrindo RouteSummaryModal: kmInicial=${currentStartKm}, dist=${distToUse.toFixed(2)}, coordenadasValidas=${sanitizedFinalCoords.length}`,
      });

      // 5. Exibe o modal
      setSummaryModalVisible(true);
    } catch (error) {
      isFinalizingRef.current = false;
      logger.error({ context: 'handleFinalizarDeslocamento', message: 'Erro ao finalizar deslocamento', error });
      Alert.alert('Erro', 'Ocorreu uma falha ao preparar o resumo do deslocamento.');
    }
  };

  const handleConfirmarResumoPasseio = async (confirmedKm: number) => {
    logger.info({
      context: 'handleConfirmarResumoPasseio',
      message: `Confirmar e salvar resumo: confirmedKm=${confirmedKm}, shiftId=${activeShiftPasseioId}`,
    });

    if (!activeShiftPasseioId) {
      logger.warn({ context: 'handleConfirmarResumoPasseio', message: 'activeShiftPasseioId não encontrado.' });
      setSummaryModalVisible(false);
      isFinalizingRef.current = false;
      return;
    }

    setIsSavingSummary(true);
    try {
      // Sanitização defensiva da rota antes de serializar para o SQLite
      let routeJson: string | undefined = undefined;
      const cleanPoints = workShiftRoute(summaryCoordinates);
      if (cleanPoints.length > 0) {
        try {
          routeJson = JSON.stringify(cleanPoints);
        } catch (jsonErr) {
          logger.warn({
            context: 'handleConfirmarResumoPasseio',
            message: 'Falha ao serializar coordenadas da rota.',
            error: jsonErr,
          });
        }
      }

      logger.info({
        context: 'handleConfirmarResumoPasseio',
        message: `Executando completePasseioShift no SQLite (shift #${activeShiftPasseioId})...`,
      });

      // Executa e AGUARDA a promessa do banco de dados ser totalmente resolvida
      await completePasseioShift(
        activeShiftPasseioId,
        confirmedKm,
        new Date().toISOString(),
        routeJson
      );

      logger.info({
        context: 'handleConfirmarResumoPasseio',
        message: `completePasseioShift resolvido com sucesso para shift #${activeShiftPasseioId}. Limpando estados...`,
      });

      // Limpeza de estado estritamente DEPOIS da resolução bem-sucedida do SQLite
      setActiveShiftPasseioId(null);
      setSummaryModalVisible(false);
      await atualizarDados();
      isFinalizingRef.current = false;

      Alert.alert(
        'Sucesso! 🎉',
        `Deslocamento registrado! O hodômetro foi atualizado para ${confirmedKm.toLocaleString('pt-BR')} km.`
      );
    } catch (error) {
      logger.error({
        context: 'handleConfirmarResumoPasseio',
        message: 'Falha ao persistir finalização do deslocamento no SQLite.',
        error,
      });
      Alert.alert(
        'Erro ao salvar',
        error instanceof Error ? error.message : 'Falha ao salvar deslocamento no banco de dados.'
      );
    } finally {
      setIsSavingSummary(false);
    }
  };

  const custoMes = (dados.gastosCarro + dados.gastosPessoais).toFixed(2);
  const insets = useSafeAreaInsets();

  return (
    <ScrollView style={stylesPasseio.container} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
      <StatusBar barStyle="light-content" />

      <View style={stylesPasseio.header}>
        <Text style={stylesPasseio.greeting}>
          {veiculoAtivo?.car_model ?? 'Meu Veículo'}
        </Text>
        <Text style={stylesPasseio.sub}>Dashboard de Passeio</Text>
      </View>

      {/* Alerta de Deslocamentos Pendentes (Classificação) */}
      <PendingShiftsAlert key={pendingRefreshKey} onUpdated={atualizarDados} />

      {/* Rastreamento Manual de Deslocamento (Passeio) */}
      <View style={stylesPasseio.tripCardContainer}>
        {automaticShiftId !== null ? (
          <View style={stylesPasseio.activeTripCard}>
            <Text style={stylesPasseio.recordingBadgeText}>DESLOCAMENTO AUTOMÁTICO EM ANDAMENTO</Text>
            <Text style={[stylesPasseio.activeTripDesc, { marginVertical: 10 }]}>
              O GPS está registrando seu trajeto. Você pode encerrar ao estacionar ou aguardar a finalização automática.
            </Text>
            <TouchableOpacity style={stylesPasseio.stopTripBtn} onPress={handleFinishAutomaticTrip}>
              <Ionicons name="stop-circle-outline" size={24} color={colors.text} style={{ marginRight: 8 }} />
              <Text style={stylesPasseio.stopTripBtnText}>FINALIZAR AUTOMÁTICO</Text>
            </TouchableOpacity>
          </View>
        ) : activeShiftPasseioId === null ? (
          <TouchableOpacity
            style={stylesPasseio.startTripBtn}
            onPress={handleIniciarDeslocamentoPrompt}
            activeOpacity={0.8}
          >
            <Ionicons name="navigate-circle" size={32} color={colors.textOnPrimary} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={stylesPasseio.startTripBtnTitle}>INICIAR DESLOCAMENTO</Text>
              <Text style={stylesPasseio.startTripBtnSub}>Rastrear trajeto e calcular Km via GPS</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textOnPrimary} />
          </TouchableOpacity>
        ) : (
          <View style={stylesPasseio.activeTripCard}>
            <View style={stylesPasseio.activeTripHeader}>
              <View style={stylesPasseio.recordingBadge}>
                <View style={stylesPasseio.pulsingDot} />
                <Text style={stylesPasseio.recordingBadgeText}>GRAVANDO ROTA GPS</Text>
              </View>
              <Text style={stylesPasseio.activeTripKm}>+{distanceKm.toFixed(2)} km</Text>
            </View>

            <Text style={stylesPasseio.activeTripDesc}>
              Início: {trackingStartKm || (dados.kmAtual || veiculoAtivo?.km_atual || 0)} km • Odômetro sugerido: {Math.round((trackingStartKm || (dados.kmAtual || 0)) + distanceKm)} km
            </Text>

            <TouchableOpacity
              style={stylesPasseio.stopTripBtn}
              onPress={handleFinalizarDeslocamento}
              activeOpacity={0.8}
            >
              <Ionicons name="stop-circle-outline" size={24} color={colors.text} style={{ marginRight: 8 }} />
              <Text style={stylesPasseio.stopTripBtnText}>FINALIZAR DESLOCAMENTO</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Saúde do veículo */}
      <View style={stylesPasseio.card}>
        <View style={stylesPasseio.cardHeader}>
          <Ionicons name="heart-outline" size={20} color={colors.primary} />
          <Text style={stylesPasseio.cardTitle}>Saúde do Veículo</Text>
        </View>
        <View style={stylesPasseio.statRow}>
          <View style={stylesPasseio.statItem}>
            <Ionicons name="speedometer-outline" size={22} color={colors.textSecondary} />
            <Text style={stylesPasseio.statLabel}>Odômetro</Text>
            <Text style={stylesPasseio.statValue}>
              {(dados.kmAtual || veiculoAtivo?.km_atual || 0).toLocaleString('pt-BR')} km
            </Text>
          </View>
          <View style={stylesPasseio.statItem}>
            <Ionicons name="flask-outline" size={22} color={colors.textSecondary} />
            <Text style={stylesPasseio.statLabel}>Consumo</Text>
            <Text style={stylesPasseio.statValue}>
              {dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado} {consumptionUnit(veiculoAtivo?.car_fuel)}
            </Text>
          </View>
        </View>
      </View>

      {/* Alertas de manutenção */}
      {alertasManutencao.length > 0 && (
        <View style={[stylesPasseio.card, { borderColor: colors.warning, borderWidth: 1 }]}>
          <View style={stylesPasseio.cardHeader}>
            <Ionicons name="warning-outline" size={20} color={colors.warning} />
            <Text style={[stylesPasseio.cardTitle, { color: colors.warning }]}>Manutenções Próximas</Text>
          </View>
          {alertasManutencao.slice(0, 3).map((r) => (
            <Text key={r.id} style={stylesPasseio.alertItem}>
              • {r.title}
            </Text>
          ))}
          <TouchableOpacity onPress={() => router.push('/manutencao')} style={stylesPasseio.linkBtn}>
            <Text style={stylesPasseio.linkText}>Ver manutenções →</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Gastos do mês */}
      <View style={stylesPasseio.card}>
        <View style={stylesPasseio.cardHeader}>
          <Ionicons name="wallet-outline" size={20} color={colors.danger} />
          <Text style={stylesPasseio.cardTitle}>Gastos do Mês</Text>
        </View>
        <View style={stylesPasseio.grid}>
          <DashboardCard title="Gastos do veículo" value={dados.gastosCarro.toFixed(2)} unit="R$" alertColor={colors.warning} />
          <DashboardCard title="Despesas" value={dados.gastosPessoais.toFixed(2)} unit="R$" alertColor={colors.danger} />
          <DashboardCard
            title="Total Mês"
            value={custoMes}
            unit="R$"
            alertColor={dados.gastosCarro + dados.gastosPessoais > 0 ? colors.danger : colors.muted}
          />
          <DashboardCard title={dados.offerOperatingCost?.source === 'referencia' ? 'Custo/km (referência)' : dados.partialEnergyPrice && dados.offerOperatingCost ? 'Custo/km (recargas com valor)' : 'Custo/km'} value={getCustoPorKm()} unit={dados.offerOperatingCost ? "R$" : ""} alertColor={dados.offerOperatingCost === null ? colors.muted : colors.primary} />
        </View>
      </View>

      {/* Ações rápidas */}
      <View style={stylesPasseio.actionsRow}>
        <TouchableOpacity
          style={[stylesPasseio.actionBtn, { backgroundColor: colors.warning }]}
          onPress={() => router.push('/abastecer')}
        >
          <Ionicons name="color-fill" size={22} color={colors.textOnPrimary} />
          <Text style={stylesPasseio.actionBtnText}>{consumptionUnit(veiculoAtivo?.car_fuel) === 'kWh/100 km' ? 'RECARREGAR' : 'ABASTECER / RECARGA'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[stylesPasseio.actionBtn, { backgroundColor: colors.accentBlue }]}
          onPress={() => router.push('/despesas')}
        >
          <Ionicons name="wallet" size={22} color={colors.text} />
          <Text style={[stylesPasseio.actionBtnText, { color: colors.text }]}>DESPESAS</Text>
        </TouchableOpacity>
      </View>

      {/* Modal Confirmação de Km Inicial */}
      <Modal
        visible={startModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setStartModalVisible(false)}
      >
        <View style={stylesPasseio.modalBackdrop}>
          <View style={stylesPasseio.modalCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
              <Ionicons name="navigate" size={22} color={colors.primary} style={{ marginRight: 8 }} />
              <Text style={stylesPasseio.modalTitle}>Iniciar Deslocamento</Text>
            </View>
            <Text style={stylesPasseio.modalSubtitle}>
              Confirme a quilometragem atual marcada no painel do veículo:
            </Text>

            <TextInput
              style={stylesPasseio.kmInputModal}
              value={kmConfirmInput}
              onChangeText={setKmConfirmInput}
              keyboardType="numeric"
              selectTextOnFocus
              placeholder="00000"
              placeholderTextColor={colors.muted}
            />

            <View style={stylesPasseio.modalActions}>
              <TouchableOpacity
                style={stylesPasseio.modalCancelBtn}
                onPress={() => setStartModalVisible(false)}
              >
                <Text style={stylesPasseio.modalCancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={stylesPasseio.modalConfirmBtn}
                onPress={handleConfirmarInicioDeslocamento}
              >
                <Text style={stylesPasseio.modalConfirmBtnText}>Iniciar GPS</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal de Resumo com Mapa */}
      <RouteSummaryModal
        visible={summaryModalVisible}
        onClose={() => {
          if (isSavingSummary) return;
          setSummaryModalVisible(false);
          isFinalizingRef.current = false;
        }}
        onConfirm={handleConfirmarResumoPasseio}
        kmInicial={summaryKmInicial}
        distanciaGpsKm={summaryDistanciaGps}
        routeCoordinates={summaryCoordinates}
        title="Resumo do Deslocamento"
        confirmText="Confirmar e Salvar Km"
        isSaving={isSavingSummary}
      />
    </ScrollView>
  );
}

const stylesPasseio = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 20 },
  header: { marginTop: 8, marginBottom: 16 },
  greeting: { color: colors.text, fontSize: 24, fontWeight: 'bold' },
  sub: { color: colors.textSecondary, fontSize: 14 },
  tripCardContainer: {
    marginBottom: 16,
  },
  startTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 14,
    elevation: 3,
  },
  startTripBtnTitle: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: 'bold',
  },
  startTripBtnSub: {
    color: colors.textOnPrimary + 'CC',
    fontSize: 12,
    marginTop: 2,
  },
  activeTripCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  activeTripHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  recordingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.danger + '20',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
    marginRight: 6,
  },
  recordingBadgeText: {
    color: colors.danger,
    fontSize: 11,
    fontWeight: 'bold',
  },
  activeTripKm: {
    color: colors.primary,
    fontSize: 20,
    fontWeight: 'bold',
  },
  activeTripDesc: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 14,
  },
  stopTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger,
    padding: 14,
    borderRadius: 10,
  },
  stopTripBtnText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold',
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
  modalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  modalSubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    marginTop: 6,
    marginBottom: 16,
    lineHeight: 20,
  },
  kmInputModal: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 10,
    padding: 14,
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
    marginBottom: 20,
  },
  modalActions: {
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: 'bold' },
  statRow: { flexDirection: 'row', justifyContent: 'space-around' },
  statItem: { alignItems: 'center', gap: 4 },
  statLabel: { color: colors.muted, fontSize: 12 },
  statValue: { color: colors.primary, fontSize: 16, fontWeight: 'bold' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  alertItem: { color: colors.warning, fontSize: 14, marginVertical: 2 },
  linkBtn: { marginTop: 8 },
  linkText: { color: colors.primary, fontWeight: 'bold', fontSize: 13 },
  actionsRow: { flexDirection: 'row', gap: 12 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    elevation: 2,
  },
  actionBtnText: { color: colors.textOnPrimary, fontWeight: 'bold', fontSize: 15 },
});

// ============================================================
// Dashboard de TRABALHO (motorista de app)
// ============================================================
function DashboardTrabalho() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { dados, getCustoPorKm, turnoAbertoId, atualizarDados, veiculoAtivo } = useData();
  const [nomeMotorista, setNomeMotorista] = useState('');
  const { isTracking, distanceKm, startTracking } = useLocationTracking();

  useFocusEffect(
    useCallback(() => {
      import('@/database/services').then(({ getAllSettings }) => {
        getAllSettings().then((s) => setNomeMotorista(s['driver_name'] || ''));
      });
      void atualizarDados();

      // Se há um turno aberto e o GPS não estava ativo, retoma o rastreamento
      if (turnoAbertoId && !locationTrackingService.getState().isTracking) {
        getOpenShift(veiculoAtivo?.id, 'work_shift').then((openShift) => {
          if (openShift && openShift.id === turnoAbertoId && canResumeManually(openShift, 'work_shift')) {
            let existingPoints: LocationPoint[] = [];
            if (openShift.route_polyline) {
              try {
                const parsed = JSON.parse(openShift.route_polyline);
                if (Array.isArray(parsed)) existingPoints = parsed;
              } catch {}
            }
            void startTracking(openShift.id, openShift.start_km, existingPoints, 'work_shift').catch(() => {});
          }
        }).catch(() => {});
      }
    }, [atualizarDados, turnoAbertoId, veiculoAtivo?.id])
  );

  const custoKm = getCustoPorKm();
  const progressoMeta = dados.metaMensal > 0 ? dados.faturamento / dados.metaMensal : 0;
  const porcentagemMeta = Math.min(100, Math.round(progressoMeta * 100));
  const horasHoje = Math.max(dados.horasTrabalhadasHojeDecimal || 0, 0);
  const horasHojePct = (horasHoje / HORAS_DIA_LIMITE) * 100;
  const horasHojePctClamped = Math.min(100, Math.round(horasHojePct));
  const horasExcedidas = Math.max(horasHoje - HORAS_DIA_LIMITE, 0);
  const barraHorasColor = horasExcedidas > 0 ? colors.danger : colors.primary;

  const getCorCusto = () => {
    const valor = dados.offerOperatingCost?.perKm ?? NaN;
    if (!Number.isFinite(valor)) return colors.muted;
    if (valor > 1.0) return colors.danger;
    if (valor > 0.7) return colors.warning;
    return colors.primary;
  };

  const corLucroOp = dados.lucroOperacional >= 0 ? colors.primary : colors.danger;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: Math.max(insets.bottom, 16) + 16 }}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>{nomeMotorista ? `Ola, ${nomeMotorista}` : 'Uber Lucrativo'}</Text>
            <Text style={styles.subGreeting}>Visao Geral do Negocio</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/configuracoes')}>
            <Ionicons name="settings-outline" size={24} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.goalContainer}>
          <View style={styles.goalRow}>
            <Text style={styles.goalText}>Meta: R$ {dados.metaMensal}</Text>
            <Text style={[styles.goalText, { color: colors.primary }]}>{porcentagemMeta}%</Text>
          </View>
          <View style={styles.progressBarBackground}>
            <View style={[styles.progressBarFill, { width: `${porcentagemMeta}%` }]} />
          </View>

          <View style={styles.goalRowHours}>
            <Text style={styles.goalText}>Horas trabalhadas hoje: {dados.horasTrabalhadasHoje}</Text>
            {horasExcedidas > 0 ? (
              <Text style={[styles.goalText, { color: colors.danger }]}>+{formatHoursToHuman(horasExcedidas)}</Text>
            ) : (
              <Text style={[styles.goalText, { color: colors.primary }]}>{horasHojePctClamped}%</Text>
            )}
          </View>
          <Text style={styles.hoursSuggestion}>Sugestao: trabalhar no maximo 12h por dia.</Text>
          <View style={styles.progressBarBackground}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${Math.min(100, horasHojePct)}%`, backgroundColor: barraHorasColor },
              ]}
            />
          </View>
        </View>
      </View>

      {/* Alerta de Deslocamentos Pendentes (Classificação) */}
      <PendingShiftsAlert onUpdated={atualizarDados} />

      <View style={styles.mainContent}>
        <View style={styles.grid}>
          <DashboardCard
            title="Caixa Atual (Mao)"
            value={dados.saldoCaixa?.toFixed(2)}
            unit="R$"
            alertColor={dados.saldoCaixa >= 0 ? colors.text : colors.danger}
          />
          <DashboardCard
            title="Cofre (Lucro Operacional)"
            value={dados.lucroOperacional?.toFixed(2)}
            unit="R$"
            alertColor={corLucroOp}
          />
          <DashboardCard
            title="Faturamento Bruto"
            value={dados.faturamento?.toFixed(2)}
            unit="R$"
            alertColor={colors.primary}
          />
          <DashboardCard
            title="Gastos Totais (Car+Pes)"
            value={(dados.gastosCarro + dados.gastosPessoais)?.toFixed(2)}
            unit="R$"
            alertColor={colors.danger}
          />
          <DashboardCard title={dados.offerOperatingCost?.source === 'referencia' ? 'Custo/km (referência)' : dados.partialEnergyPrice && dados.offerOperatingCost ? 'Custo/km (recargas com valor)' : 'Custo por km'} value={custoKm} unit={dados.offerOperatingCost ? 'R$' : ''} alertColor={getCorCusto()} />
          <DashboardCard
            title="Consumo Medio"
            value={`${dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado} ${consumptionUnit(veiculoAtivo?.car_fuel)}`}
            unit={dados.consumoMedio > 0 ? '' : '(Est.)'}
          />
        </View>
      </View>

      <View style={styles.actionsContainer}>
        {Boolean(turnoAbertoId && isTracking) && (
          <View style={styles.liveGpsBadge}>
            <View style={styles.pulsingDotLive} />
            <Text style={styles.liveGpsText}>
              GPS Gravando Turno: +{distanceKm.toFixed(1)} km
            </Text>
          </View>
        )}

        {!turnoAbertoId ? (
          <TouchableOpacity
            style={[styles.actionButton, styles.actionPrimary]}
            onPress={() => router.push('/iniciar-dia')}
            activeOpacity={0.7}
          >
            <Ionicons name="car-sport" size={24} color={colors.textOnPrimary} style={styles.actionIcon} />
            <Text style={styles.actionButtonText}>INICIAR TURNO</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.actionButton, styles.actionDanger]}
            onPress={() => router.push('/fechar-dia')}
            activeOpacity={0.7}
          >
            <Ionicons name="stop-circle-outline" size={24} color={colors.text} style={styles.actionIcon} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextLight]}>FINALIZAR TURNO</Text>
          </TouchableOpacity>
        )}

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.warning }]}
            onPress={() => router.push('/abastecer')}
            activeOpacity={0.7}
          >
            <Ionicons name="color-fill" size={20} color={colors.textOnPrimary} style={styles.actionIconSmall} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextSmall]}>{consumptionUnit(veiculoAtivo?.car_fuel) === 'kWh/100 km' ? 'RECARREGAR' : 'ABASTECER / RECARGA'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.accentBlue }]}
            onPress={() => router.push('/despesas')}
            activeOpacity={0.7}
          >
            <Ionicons name="wallet" size={20} color={colors.text} style={styles.actionIconSmall} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextSmall, styles.actionButtonTextLight]}>
              DESPESAS
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

// ============================================================
// Exportação principal
// ============================================================
export default function HomeScreen() {
  const { veiculoAtivo } = useData();

  const router = useRouter();
  if (!veiculoAtivo) {
    return (
      <View style={styles.container}>
        <Text style={styles.subGreeting}>Selecione ou cadastre um veículo na garagem.</Text>
        <TouchableOpacity style={[styles.actionButton, styles.actionPrimary]} onPress={() => router.push('/veiculo')}>
          <Text style={styles.actionButtonText}>Abrir garagem</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (veiculoAtivo.car_function === 'passeio') {
    return <DashboardPasseio />;
  }
  return <DashboardTrabalho />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 20 },
  header: { marginTop: 18, marginBottom: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { color: colors.text, fontSize: 28, fontWeight: 'bold' },
  subGreeting: { color: colors.textSecondary, fontSize: 16 },
  goalContainer: { marginTop: 10 },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  goalRowHours: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  goalText: { color: colors.textSecondary, fontSize: 12, fontWeight: 'bold' },
  hoursSuggestion: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  progressBarBackground: { height: 8, backgroundColor: colors.inputBackground, borderRadius: 4, marginTop: 5 },
  progressBarFill: { height: 8, backgroundColor: colors.primary, borderRadius: 4 },
  mainContent: { flex: 1, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  actionsContainer: { marginTop: 8, marginBottom: 8, gap: 15 },
  actionsRow: { flexDirection: 'row', gap: 15 },
  actionButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 5,
  },
  actionPrimary: { backgroundColor: colors.primary },
  actionDanger: { backgroundColor: colors.danger },
  actionIcon: { marginRight: 10 },
  actionIconSmall: { marginRight: 8 },
  secondaryButton: { flex: 1, padding: 15 },
  actionButtonText: { color: colors.textOnPrimary, fontSize: 18, fontWeight: 'bold', textTransform: 'uppercase' },
  actionButtonTextSmall: { fontSize: 16 },
  actionButtonTextLight: { color: colors.text },
  liveGpsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary + '80',
    alignSelf: 'flex-start',
  },
  pulsingDotLive: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginRight: 8,
  },
  liveGpsText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: 'bold',
  },
});
