import { colors } from '@/constants/AppColors';
import {
  classifyPendingShift,
  discardShift,
  getPendingShiftsToClassify,
  getAllSettings,
  listVehicles,
  type ShiftRow,
  type VehicleRow,
} from '@/database/services';
import { analyzeRouteCoverage } from '@/utils/trackingRoute';
import { gpsDistanceKm } from '@/utils/gpsTrackEngine';
import { getActivityRecognitionDiagnostic } from '@/utils/activityRecognition';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RouteSummaryModal from './RouteSummaryModal';

export interface ClassifyPendingShiftModalProps {
  visible: boolean;
  onClose: () => void;
  onClassified?: () => void;
  /** Quando aberto pelo histórico, iniciar pela viagem selecionada. */
  initialShiftId?: number | null;
}

export default function ClassifyPendingShiftModal({
  visible,
  onClose,
  onClassified,
  initialShiftId = null,
}: ClassifyPendingShiftModalProps) {
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingShifts, setPendingShifts] = useState<ShiftRow[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  // Form states for the currently selected pending shift
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(null);
  const [selectedCarFunction, setSelectedCarFunction] = useState<'trabalho' | 'passeio'>('trabalho');
  const [startKmInput, setStartKmInput] = useState('');
  const [endKmInput, setEndKmInput] = useState('');

  // Map preview modal
  const [mapPreviewVisible, setMapPreviewVisible] = useState(false);

  useEffect(() => {
    if (visible) {
      loadData();
    }
  }, [visible, initialShiftId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [shifts, vecs] = await Promise.all([
        getPendingShiftsToClassify(),
        listVehicles(),
      ]);
      setPendingShifts(shifts);
      setVehicles(vecs);
      const selectedIndex = initialShiftId == null ? 0 : Math.max(0, shifts.findIndex((shift) => shift.id === initialShiftId));
      setCurrentIndex(selectedIndex);

      if (shifts.length > 0 && vecs.length > 0) {
        initFormForShift(shifts[selectedIndex], vecs);
      }
    } catch (err) {
      logger.error({ context: 'ClassifyPendingShiftModal.loadData', message: 'Erro ao carregar dados', error: err });
    } finally {
      setLoading(false);
    }
  };

  const initFormForShift = (shift: ShiftRow, vecs: VehicleRow[]) => {
    // Escolhe o veículo: o mesmo do shift se houver, ou o primeiro disponível
    const defaultVec =
      vecs.find((v) => v.id === shift.veiculo_id) ||
      vecs[0] ||
      null;

    const vecId = defaultVec ? defaultVec.id : null;
    setSelectedVehicleId(vecId);

    // Finalidade padrão
    const carFunc =
      shift.car_function === 'passeio'
        ? 'passeio'
        : (defaultVec?.car_function as 'trabalho' | 'passeio') || 'trabalho';
    setSelectedCarFunction(carFunc);

    // Calcula distância da rota GPS
    let distKm = 0;
    if (shift.route_polyline) {
      try {
        const coords = JSON.parse(shift.route_polyline);
        if (Array.isArray(coords)) {
          // Não computar distância fictícia entre fixes separados por falha GPS.
          distKm = gpsDistanceKm(coords, true);
        }
      } catch {
        distKm = 0;
      }
    }

    const startKm = shift.start_km > 0 ? shift.start_km : defaultVec?.km_atual || 0;
    const endKm =
      shift.end_km && shift.end_km > 0
        ? shift.end_km
        : Math.round(startKm + distKm);

    setStartKmInput(String(startKm));
    setEndKmInput(String(endKm));
  };

  const currentShift = pendingShifts[currentIndex] || null;

  // Extração de coordenadas e distância do deslocamento atual
  const { routeCoords, distanceCalculatedKm } = React.useMemo(() => {
    if (!currentShift?.route_polyline) {
      return { routeCoords: [], distanceCalculatedKm: 0 };
    }
    try {
      const parsed = JSON.parse(currentShift.route_polyline);
      if (!Array.isArray(parsed)) return { routeCoords: [], distanceCalculatedKm: 0 };

      const d = gpsDistanceKm(parsed, true);
      // A simplificação agora ocorre POR SEGMENTO no modal de mapa.
      return { routeCoords: parsed, distanceCalculatedKm: d };
    } catch {
      return { routeCoords: [], distanceCalculatedKm: 0 };
    }
  }, [currentShift]);

  /** Exportação local, somente por ação explícita: contém coordenadas pessoais. */
  const handleExportGpsDiagnostic = () => {
    if (!currentShift || routeCoords.length === 0) return;

    Alert.alert(
      'Exportar diagnóstico GPS',
      'O arquivo contém coordenadas, horários e pontos do seu deslocamento. Compartilhe somente com quem você confiar. Nenhum dado será enviado automaticamente.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Gerar e compartilhar',
          onPress: () => { void (async () => {
            try {
              if (!(await Sharing.isAvailableAsync())) {
                Alert.alert('Indisponível', 'O compartilhamento de arquivos não está disponível neste dispositivo.');
                return;
              }
              const settings = await getAllSettings();
              let lastAnomaly: unknown = null;
              try {
                const parsed = JSON.parse(settings['ghost_gps_last_anomaly'] || 'null');
                if (parsed?.shiftId === currentShift.id) lastAnomaly = parsed;
              } catch { /* Sem diagnóstico anterior. */ }

              let originDiagnostic: unknown = null;
              try {
                const parsed = JSON.parse(settings['ghost_gps_origin_last'] || 'null');
                if (parsed?.shiftId === currentShift.id) originDiagnostic = parsed;
              } catch { /* sem metadados de origem */ }
              let stopDiagnostic: unknown = null;
              try {
                const parsed = JSON.parse(settings['ghost_stop_last'] || 'null');
                if (parsed?.shiftId === currentShift.id) stopDiagnostic = parsed;
              } catch { /* sem metadados de parada */ }
              const coverage = analyzeRouteCoverage(routeCoords);
              const rawDistanceKm = gpsDistanceKm(routeCoords, false);
              const legs = routeCoords.slice(1).map((point, idx) => {
                const prev = routeCoords[idx];
                const t0 = typeof prev.timestamp === 'number' ? prev.timestamp : NaN;
                const t1 = typeof point.timestamp === 'number' ? point.timestamp : NaN;
                const dtSeconds = Number.isFinite(t0) && Number.isFinite(t1) ? (t1 - t0) / 1000 : null;
                // Metros em cada salto calculados sobre a rota original, não uma via inventada.
                const r = Math.PI / 180;
                const dLat = (point.latitude - prev.latitude) * r;
                const dLon = (point.longitude - prev.longitude) * r;
                const a = Math.sin(dLat / 2) ** 2 + Math.cos(prev.latitude * r) * Math.cos(point.latitude * r) * Math.sin(dLon / 2) ** 2;
                const distanceMeters = 12742000 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
                return {
                  fromPoint: idx,
                  toPoint: idx + 1,
                  dtSeconds,
                  distanceMeters: Math.round(distanceMeters),
                  inferredSpeedKmh: dtSeconds != null && dtSeconds > 0
                    ? Math.round(distanceMeters / dtSeconds * 3.6) : null,
                };
              });
              const report = {
                version: 'etapa4-stop-diagnostic',
                createdAt: new Date().toISOString(),
                trip: {
                  id: currentShift.id,
                  startTime: currentShift.start_time,
                  endTime: currentShift.end_time,
                },
                metrics: {
                  points: routeCoords.length,
                  gpsDistanceShownKm: distanceCalculatedKm,
                  allStraightEdgesKm: rawDistanceKm,
                  detectedGapCount: coverage.gapCount,
                  longestDetectedGapSeconds: coverage.longestGapSeconds,
                  longEdges: legs.filter((leg) => leg.distanceMeters >= 100),
                },
                lastAnomaly,
                originDiagnostic,
                stopDiagnostic,
                activityRecognition: getActivityRecognitionDiagnostic(),
                points: routeCoords,
              };
              const file = new File(Paths.cache, `gestor-gps-diag-${currentShift.id}-${Date.now()}.json`);
              file.create();
              await file.write(JSON.stringify(report, null, 2));
              await Sharing.shareAsync(file.uri, {
                mimeType: 'application/json',
                dialogTitle: 'Compartilhar diagnóstico do Gestor Motorista',
              });
            } catch (error) {
              logger.warn({ context: 'ClassifyPendingShiftModal.exportGps', message: 'Falha ao exportar diagnóstico GPS', error });
              Alert.alert('Erro', 'Não foi possível gerar o arquivo de diagnóstico GPS.');
            }
          })(); },
        },
      ]
    );
  };

  const handleSelectVehicle = (vec: VehicleRow) => {
    setSelectedVehicleId(vec.id);
    setSelectedCarFunction(vec.car_function === 'passeio' ? 'passeio' : 'trabalho');
    setStartKmInput(String(vec.km_atual));
    setEndKmInput(String(Math.round(vec.km_atual + distanceCalculatedKm)));
  };

  const handleNextShiftOrClose = (remainingShifts: ShiftRow[]) => {
    setPendingShifts(remainingShifts);
    if (remainingShifts.length === 0) {
      onClassified?.();
      onClose();
    } else {
      const nextIdx = Math.min(currentIndex, remainingShifts.length - 1);
      setCurrentIndex(nextIdx);
      initFormForShift(remainingShifts[nextIdx], vehicles);
      onClassified?.();
    }
  };

  const handleDiscard = () => {
    if (!currentShift) return;

    Alert.alert(
      'Descartar Deslocamento',
      'Tem certeza que deseja descartar este deslocamento? Ele não será contabilizado.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: async () => {
            try {
              await discardShift(currentShift.id);
              const remaining = pendingShifts.filter((s) => s.id !== currentShift.id);
              handleNextShiftOrClose(remaining);
            } catch (err) {
              Alert.alert('Erro', 'Não foi possível descartar o deslocamento.');
            }
          },
        },
      ]
    );
  };

  const handleConfirmClassification = async () => {
    if (!currentShift) return;

    if (!selectedVehicleId) {
      Alert.alert('Atenção', 'Selecione o veículo utilizado no deslocamento.');
      return;
    }

    const startKm = parseInt(startKmInput, 10);
    const endKm = parseInt(endKmInput, 10);

    if (!Number.isFinite(startKm) || startKm < 0) {
      Alert.alert('Km Inicial Inválida', 'Informe uma quilometragem inicial válida.');
      return;
    }

    if (!Number.isFinite(endKm) || endKm < startKm) {
      Alert.alert(
        'Km Final Inválida',
        'A quilometragem final deve ser um número maior ou igual à quilometragem inicial.'
      );
      return;
    }

    setSaving(true);
    try {
      await classifyPendingShift(currentShift.id, {
        veiculoId: selectedVehicleId,
        carFunction: selectedCarFunction,
        startKm,
        endKm,
        routePolyline: currentShift.route_polyline || undefined,
      });

      Alert.alert('Sucesso! 🎉', 'Deslocamento classificado e salvo com sucesso.');
      const remaining = pendingShifts.filter((s) => s.id !== currentShift.id);
      handleNextShiftOrClose(remaining);
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao classificar deslocamento.');
    } finally {
      setSaving(false);
    }
  };

  const formatDateTime = (isoString?: string | null) => {
    if (!isoString) return '--';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;
    return `${date.toLocaleDateString('pt-BR')} às ${date.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalContent}
        >
          {/* Header */}
          <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
            <View style={styles.headerInfo}>
              <View style={styles.badgePending}>
                <Ionicons name="alert-circle" size={16} color="#FFD32A" />
                <Text style={styles.badgeText}>Deslocamento Pendente</Text>
              </View>
              <Text style={styles.headerTitle}>Classificar Viagem</Text>
              {pendingShifts.length > 0 && (
                <Text style={styles.headerSubtitle}>
                  Deslocamento {currentIndex + 1} de {pendingShifts.length}
                </Text>
              )}
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>Carregando pendências...</Text>
            </View>
          ) : !currentShift ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="checkmark-circle-outline" size={64} color={colors.primary} />
              <Text style={styles.emptyTitle}>Tudo em ordem!</Text>
              <Text style={styles.emptySubtitle}>
                Não existem deslocamentos pendentes de classificação no momento.
              </Text>
              <TouchableOpacity style={styles.btnDone} onPress={onClose}>
                <Text style={styles.btnDoneText}>Fechar</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView
              style={styles.body}
              contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 16 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Card Resumo do Deslocamento */}
              <View style={styles.tripCard}>
                <View style={styles.tripCardRow}>
                  <Ionicons name="time-outline" size={18} color={colors.primary} />
                  <Text style={styles.tripCardLabel}>Início:</Text>
                  <Text style={styles.tripCardValue}>{formatDateTime(currentShift.start_time)}</Text>
                </View>

                {currentShift.end_time && (
                  <View style={styles.tripCardRow}>
                    <Ionicons name="flag-outline" size={18} color={colors.textSecondary} />
                    <Text style={styles.tripCardLabel}>Fim:</Text>
                    <Text style={styles.tripCardValue}>{formatDateTime(currentShift.end_time)}</Text>
                  </View>
                )}

                <View style={styles.tripCardRow}>
                  <Ionicons name="navigate-outline" size={18} color={colors.primary} />
                  <Text style={styles.tripCardLabel}>Distância GPS:</Text>
                  <Text style={[styles.tripCardValue, { color: colors.primary, fontWeight: 'bold' }]}>
                    {distanceCalculatedKm.toFixed(1)} km
                  </Text>
                </View>

                {routeCoords.length > 0 && (
                  <TouchableOpacity
                    style={styles.btnViewMap}
                    onPress={() => setMapPreviewVisible(true)}
                  >
                    <Ionicons name="map" size={18} color={colors.primary} />
                    <Text style={styles.btnViewMapText}>Visualizar Rota no Mapa</Text>
                  </TouchableOpacity>
                )}
                {routeCoords.length > 0 && Platform.OS !== 'web' && (
                  <TouchableOpacity
                    onPress={handleExportGpsDiagnostic}
                    style={{ paddingVertical: 12, alignItems: 'center' }}
                    accessibilityRole="button"
                    accessibilityLabel="Exportar diagnóstico GPS da viagem"
                  >
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                      Exportar diagnóstico GPS (teste)
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Seletor de Veículo */}
              <Text style={styles.sectionTitle}>1. Selecione o Veículo Utilizado</Text>
              {vehicles.length === 0 ? (
                <Text style={styles.warningText}>Nenhum veículo cadastrado no sistema.</Text>
              ) : (
                <View style={styles.vehicleSelectorGrid}>
                  {vehicles.map((v) => {
                    const isSelected = selectedVehicleId === v.id;
                    return (
                      <TouchableOpacity
                        key={v.id}
                        style={[
                          styles.vehicleChip,
                          isSelected && styles.vehicleChipSelected,
                        ]}
                        onPress={() => handleSelectVehicle(v)}
                      >
                        <Ionicons
                          name={isSelected ? 'car' : 'car-outline'}
                          size={20}
                          color={isSelected ? colors.textOnPrimary : colors.textSecondary}
                        />
                        <View style={{ marginLeft: 8 }}>
                          <Text
                            style={[
                              styles.vehicleChipTitle,
                              isSelected && styles.vehicleChipTextSelected,
                            ]}
                          >
                            {v.car_model || 'Veículo'}
                          </Text>
                          {v.car_plate && (
                            <Text
                              style={[
                                styles.vehicleChipSub,
                                isSelected && styles.vehicleChipTextSelected,
                              ]}
                            >
                              {v.car_plate} • {v.km_atual.toLocaleString('pt-BR')} km
                            </Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Seletor de Finalidade */}
              <Text style={styles.sectionTitle}>2. Finalidade do Deslocamento</Text>
              <View style={styles.functionSelector}>
                <TouchableOpacity
                  style={[
                    styles.functionBtn,
                    selectedCarFunction === 'trabalho' && styles.functionBtnSelectedWork,
                  ]}
                  onPress={() => setSelectedCarFunction('trabalho')}
                >
                  <Ionicons
                    name="briefcase"
                    size={18}
                    color={selectedCarFunction === 'trabalho' ? '#FFF' : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.functionBtnText,
                      selectedCarFunction === 'trabalho' && styles.functionBtnTextSelected,
                    ]}
                  >
                    Trabalho (App / Táxi)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.functionBtn,
                    selectedCarFunction === 'passeio' && styles.functionBtnSelectedPleasure,
                  ]}
                  onPress={() => setSelectedCarFunction('passeio')}
                >
                  <Ionicons
                    name="happy"
                    size={18}
                    color={selectedCarFunction === 'passeio' ? '#FFF' : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.functionBtnText,
                      selectedCarFunction === 'passeio' && styles.functionBtnTextSelected,
                    ]}
                  >
                    Passeio (Pessoal)
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Conferência de Quilometragem */}
              <Text style={styles.sectionTitle}>3. Conferência de Odômetro (Km)</Text>
              <View style={styles.kmRow}>
                <View style={styles.kmInputContainer}>
                  <Text style={styles.kmLabel}>Km Inicial</Text>
                  <TextInput
                    style={styles.kmInput}
                    value={startKmInput}
                    onChangeText={setStartKmInput}
                    keyboardType="numeric"
                    placeholder="00000"
                    placeholderTextColor={colors.muted}
                  />
                </View>

                <View style={styles.kmArrow}>
                  <Ionicons name="arrow-forward" size={20} color={colors.textSecondary} />
                </View>

                <View style={styles.kmInputContainer}>
                  <Text style={styles.kmLabel}>Km Final</Text>
                  <TextInput
                    style={styles.kmInput}
                    value={endKmInput}
                    onChangeText={setEndKmInput}
                    keyboardType="numeric"
                    placeholder="00000"
                    placeholderTextColor={colors.muted}
                  />
                </View>
              </View>

              {/* Botões de Ação */}
              <View style={styles.actionButtonsContainer}>
                <TouchableOpacity
                  style={styles.btnDiscard}
                  onPress={handleDiscard}
                  disabled={saving}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  <Text style={styles.btnDiscardText}>Descartar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.btnConfirm}
                  onPress={handleConfirmClassification}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={20} color="#FFF" />
                      <Text style={styles.btnConfirmText}>Confirmar e Salvar</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}

          {/* Modal de Mapa Compartilhado para Pré-visualização da Rota */}
          <RouteSummaryModal
            visible={mapPreviewVisible}
            onClose={() => setMapPreviewVisible(false)}
            onConfirm={(finalKm) => {
              setEndKmInput(String(finalKm));
              setMapPreviewVisible(false);
            }}
            kmInicial={parseInt(startKmInput, 10) || 0}
            distanciaGpsKm={distanceCalculatedKm}
            routeCoordinates={routeCoords}
            title="Trajeto do Deslocamento"
            confirmText="Usar esta Km Final"
          />
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    minHeight: '70%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerInfo: {
    flex: 1,
  },
  badgePending: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 211, 42, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginBottom: 6,
    gap: 4,
  },
  badgeText: {
    color: '#FFD32A',
    fontSize: 12,
    fontWeight: 'bold',
  },
  headerTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    color: colors.textSecondary,
    marginTop: 12,
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 16,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  btnDone: {
    backgroundColor: colors.primary,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 12,
  },
  btnDoneText: {
    color: colors.textOnPrimary,
    fontWeight: 'bold',
    fontSize: 15,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  tripCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
  },
  tripCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  tripCardLabel: {
    color: colors.textSecondary,
    fontSize: 14,
    marginLeft: 8,
    marginRight: 6,
  },
  tripCardValue: {
    color: colors.text,
    fontSize: 14,
  },
  btnViewMap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(76, 209, 55, 0.12)',
    gap: 6,
  },
  btnViewMapText: {
    color: colors.primary,
    fontWeight: 'bold',
    fontSize: 13,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 10,
    marginTop: 4,
  },
  vehicleSelectorGrid: {
    gap: 8,
    marginBottom: 20,
  },
  vehicleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  vehicleChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  vehicleChipTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: 'bold',
  },
  vehicleChipSub: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  vehicleChipTextSelected: {
    color: colors.textOnPrimary,
  },
  warningText: {
    color: colors.warning,
    fontSize: 13,
    marginBottom: 16,
  },
  functionSelector: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  functionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  functionBtnSelectedWork: {
    backgroundColor: '#00A8FF',
    borderColor: '#00A8FF',
  },
  functionBtnSelectedPleasure: {
    backgroundColor: '#9C88FF',
    borderColor: '#9C88FF',
  },
  functionBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  functionBtnTextSelected: {
    color: '#FFF',
    fontWeight: 'bold',
  },
  kmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  kmInputContainer: {
    flex: 1,
  },
  kmLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 6,
  },
  kmInput: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlign: 'center',
  },
  kmArrow: {
    paddingHorizontal: 12,
    paddingTop: 18,
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  btnDiscard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: 'rgba(232, 65, 24, 0.08)',
    gap: 6,
  },
  btnDiscardText: {
    color: colors.danger,
    fontWeight: 'bold',
    fontSize: 14,
  },
  btnConfirm: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.primary,
    gap: 6,
  },
  btnConfirmText: {
    color: colors.textOnPrimary,
    fontWeight: 'bold',
    fontSize: 14,
  },
});
