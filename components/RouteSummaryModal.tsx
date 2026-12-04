import { workShiftArea } from '@/utils/workShiftArea';
import { colors } from '@/constants/AppColors';
import { RouteCoordinate, sanitizeRouteCoordinates } from '@/utils/distance';
import { displayRouteSegments, workShiftSegmentDetails } from '@/utils/trackingRoute';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  LayoutChangeEvent,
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

// Importação condicional para segurança no bundler/web
let MapView: any = null;
let Polyline: any = null;
let Polygon: any = null;
let Marker: any = null;

if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default || Maps;
    Polyline = Maps.Polyline;
    Marker = Maps.Marker;
    Polygon = Maps.Polygon;
  } catch {
    // Fallback se não disponível
  }
}

export { RouteCoordinate, sanitizeRouteCoordinates };

export interface RouteSummaryModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (finalKm: number) => Promise<void> | void;
  kmInicial: number;
  distanciaGpsKm: number;
  routeCoordinates: { latitude: number; longitude: number; timestamp?: number }[];
  title?: string;
  confirmText?: string;
  isSaving?: boolean;
  /** Visualização sem editar ou confirmar o hodômetro. */
  readOnly?: boolean;
  selectableWorkSegments?: boolean;
  showTripStops?: boolean;
  kmFinalRegistrada?: number | null;
}

export default function RouteSummaryModal({
  visible,
  onClose,
  onConfirm,
  kmInicial = 0,
  distanciaGpsKm = 0,
  routeCoordinates = [],
  title = 'Resumo do Deslocamento',
  confirmText = 'Confirmar e Finalizar',
  isSaving = false,
  readOnly = false,
  selectableWorkSegments = false,
  showTripStops = false,
  kmFinalRegistrada = null,
}: RouteSummaryModalProps) {
  const insets = useSafeAreaInsets();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const sections = useMemo(() => (selectableWorkSegments || showTripStops) ? workShiftSegmentDetails(routeCoordinates) : [],
    [selectableWorkSegments, showTripStops, routeCoordinates]);
  const tripStops = useMemo(() => showTripStops ? sections.flatMap(section => section.stops) : [], [showTripStops, sections]);
  const [areaMode, setAreaMode] = useState(false);
  const areas = useMemo(() => areaMode ? workShiftArea(routeCoordinates) : [],
    [areaMode, routeCoordinates]);
  const selected = selectedIndex === null ? undefined : sections[selectedIndex];
  useEffect(() => { setSelectedIndex(null); setAreaMode(false); }, [visible, routeCoordinates]);
  const mapRef = useRef<any>(null);
  const [isMapReady, setIsMapReady] = useState(false);
  const [isModalShown, setIsModalShown] = useState(false);
  const [mapLayout, setMapLayout] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!visible) {
      setIsMapReady(false);
      setIsModalShown(false);
      setMapLayout({ width: 0, height: 0 });
    }
  }, [visible]);

  // Preserva timestamps até dividir lacunas; sanitizar apenas lat/lon aqui
  // conectaria novamente pontos sem cobertura GPS.
  const routePresentation = useMemo(
    () => displayRouteSegments(routeCoordinates, 400),
    [routeCoordinates]
  );
  const displayCoords = useMemo(
    () => routePresentation.segments.flat(),
    [routePresentation]
  );
  const hasValidPolyline = routePresentation.segments.some((segment) => segment.length >= 2);

  const effectiveDist = Math.max(Number.isFinite(distanciaGpsKm) ? distanciaGpsKm : 0, 0);
  const effectiveStartKm = Number.isFinite(kmInicial) ? kmInicial : 0;
  const suggestedKm = Math.round(effectiveStartKm + effectiveDist);
  const [kmFinalInput, setKmFinalInput] = useState<string>(String(suggestedKm));

  useEffect(() => {
    if (visible) {
      const calculated = Math.round(effectiveStartKm + effectiveDist);
      setKmFinalInput(String(calculated > 0 ? calculated : effectiveStartKm));
    }
  }, [visible, effectiveStartKm, effectiveDist]);

  // Calcula a bounding box para enquadrar a rota percorrida no mapa com proteção contra NaN
  const initialRegion = useMemo(() => {
    if (displayCoords.length === 0) {
      return {
        latitude: -23.5505,
        longitude: -46.6333,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      };
    }

    let minLat = displayCoords[0].latitude;
    let maxLat = displayCoords[0].latitude;
    let minLng = displayCoords[0].longitude;
    let maxLng = displayCoords[0].longitude;

    for (const point of displayCoords) {
      minLat = Math.min(minLat, point.latitude);
      maxLat = Math.max(maxLat, point.latitude);
      minLng = Math.min(minLng, point.longitude);
      maxLng = Math.max(maxLng, point.longitude);
    }

    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;
    const latDelta = Math.max((maxLat - minLat) * 1.4, 0.008);
    const lngDelta = Math.max((maxLng - minLng) * 1.4, 0.008);

    if (
      !Number.isFinite(midLat) ||
      !Number.isFinite(midLng) ||
      !Number.isFinite(latDelta) ||
      !Number.isFinite(lngDelta)
    ) {
      return {
        latitude: -23.5505,
        longitude: -46.6333,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      };
    }

    return {
      latitude: midLat,
      longitude: midLng,
      latitudeDelta: latDelta,
      longitudeDelta: lngDelta,
    };
  }, [displayCoords]);

  // Só interage com o mapa nativo após o Modal ser mostrado, o mapa ficar
  // pronto e o layout fornecer dimensões positivas. Evita fitToCoordinates
  // em um MapView com largura/altura zero no Android.
  useEffect(() => {
    if (
      !visible || !isModalShown || !isMapReady || !mapRef.current ||
      mapLayout.width < 50 || mapLayout.height < 50 || displayCoords.length === 0
    ) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      const map = mapRef.current;
      if (!map) return;
      try {
        if (hasValidPolyline) {
          map.fitToCoordinates(displayCoords, {
            edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
            animated: false,
          });
        } else {
          map.animateToRegion({
            latitude: displayCoords[0].latitude,
            longitude: displayCoords[0].longitude,
            latitudeDelta: 0.015,
            longitudeDelta: 0.015,
          }, 250);
        }
      } catch (error) {
        // A exceção nativa ainda deve ser investigada via adb logcat;
        // um try/catch JS não intercepta todas as falhas do MapView.
        console.warn('[RouteSummaryModal] Falha ao ajustar mapa:', error);
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [visible, isModalShown, isMapReady, mapLayout.width, mapLayout.height, displayCoords, hasValidPolyline]);

  const parsedFinalKm = parseInt(kmFinalInput, 10) || effectiveStartKm;
  const rodagemCalculada = Math.max(0, (readOnly && kmFinalRegistrada != null ? kmFinalRegistrada : parsedFinalKm) - effectiveStartKm);

  const handleAdjustKm = (delta: number) => {
    const current = parseInt(kmFinalInput, 10) || suggestedKm;
    const updated = Math.max(effectiveStartKm, current + delta);
    setKmFinalInput(String(updated));
  };

  const handleConfirm = () => {
    const finalKmNum = parseInt(kmFinalInput, 10);
    if (!Number.isFinite(finalKmNum) || finalKmNum <= 0) {
      Alert.alert('Valor inválido', 'Por favor, informe uma quilometragem final válida.');
      return;
    }

    if (finalKmNum < effectiveStartKm) {
      Alert.alert(
        'Quilometragem Inválida',
        `A Km final (${finalKmNum}) não pode ser menor que a Km inicial (${effectiveStartKm}).`
      );
      return;
    }

    void onConfirm(finalKmNum);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
      onShow={() => setIsModalShown(true)}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton} disabled={isSaving}>
            <Ionicons name="close" size={26} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{title}</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          {selectableWorkSegments && MapView && Polygon && displayCoords.length > 0 && (
            <View style={{ flexDirection: 'row' }}>
              {['Percursos', 'Área de atuação'].map((label, index) => (
                <TouchableOpacity key={label} accessibilityRole="button"
                  accessibilityState={{ selected: areaMode === (index === 1) }}
                  style={[styles.segmentButton, areaMode === (index === 1) && { borderColor: colors.primary }]}
                  onPress={() => setAreaMode(index === 1)}>
                  <Text style={styles.statLabel}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          {areaMode && <Text style={styles.kmCardDesc}>Regiões aproximadas com registros GPS. As ruas percorridas aparecem em Percursos.</Text>}
          <View style={styles.mapContainer}>
            {Platform.OS !== 'web' && MapView && displayCoords.length > 0 ? (
              <MapView
                ref={mapRef}
                style={styles.map}
                initialRegion={initialRegion}
                showsUserLocation={false}
                showsCompass
                onMapReady={() => setIsMapReady(true)}
                onLayout={(event: LayoutChangeEvent) => {
                  const { width, height } = event.nativeEvent.layout;
                  if (Number.isFinite(width) && Number.isFinite(height)) {
                    setMapLayout((previous) =>
                      previous.width === width && previous.height === height
                        ? previous
                        : { width, height }
                    );
                  }
                }}
              >
                {areaMode && Polygon && areas.map(area => (
                  <Polygon key={area.key} coordinates={area.coordinates}
                    fillColor="rgba(24, 159, 126, 0.32)" strokeColor="transparent" strokeWidth={0} />
                ))}
                {!areaMode && hasValidPolyline && Polyline && routePresentation.segments.map((segment, index) => (
                  segment.length >= 2 ? (
                    <Polyline
                      key={`route-segment-${index}`}
                      coordinates={segment}
                      tappable={selectableWorkSegments}
                      onPress={selectableWorkSegments ? () => setSelectedIndex(index) : undefined}
                      strokeColor={selectedIndex === index ? colors.warning : colors.primary}
                      strokeWidth={4}
                    />
                  ) : null
                ))}
                {/* Trechos amostrados com pouca densidade: linha laranja indica
                    ligação estimada entre fixes, NÃO uma rua confirmada. */}
                {!areaMode && Polyline && routePresentation.sparseEdges.map((edge, index) => (
                  <Polyline
                    key={`route-uncertain-${index}`}
                    coordinates={edge}
                    strokeColor={colors.warning}
                    strokeWidth={5}
                    lineDashPattern={[8, 7]}
                    tappable={selectableWorkSegments}
                    onPress={selectableWorkSegments ? () => {
                      const section = sections.findIndex(s => s.points.includes(edge[0]));
                      if (section >= 0) setSelectedIndex(section);
                    } : undefined}
                  />
                ))}
                {!areaMode && Marker && sections.flatMap((section, index) => section.stops.map((stop, stopIndex) => (
                  <Marker key={`stop-${index}-${stopIndex}`} coordinate={stop}
                    title={showTripStops ? 'Possível parada' : `Possível parada · Trecho ${index + 1}`}
                    description={`${new Date(stop.start).toLocaleTimeString('pt-BR')}–${new Date(stop.end).toLocaleTimeString('pt-BR')} · ${Math.floor((stop.end - stop.start) / 60000)} min`}
                    pinColor={colors.warning} onPress={selectableWorkSegments ? () => setSelectedIndex(index) : undefined} />
                )))}
                {!areaMode && Marker && displayCoords.length >= 1 && (
                  <Marker
                    coordinate={{
                      latitude: displayCoords[0].latitude,
                      longitude: displayCoords[0].longitude,
                    }}
                    title="Início"
                    pinColor="green"
                  />
                )}
                {!areaMode && Marker && displayCoords.length >= 2 && (
                  <Marker
                    coordinate={{
                      latitude: displayCoords[displayCoords.length - 1].latitude,
                      longitude: displayCoords[displayCoords.length - 1].longitude,
                    }}
                    title="Fim"
                    pinColor="red"
                  />
                )}
              </MapView>
            ) : (
              <View style={styles.mapFallback}>
                <Ionicons name="map-outline" size={44} color={colors.primary} />
                <Text style={styles.mapFallbackText}>
                  {displayCoords.length > 0
                    ? `${displayCoords.length} pontos de GPS capturados`
                    : 'Trajeto registrado via odômetro'}
                </Text>
                <Text style={styles.mapFallbackSub}>
                  Distância GPS calculada: +{effectiveDist.toFixed(1)} km
                </Text>
              </View>
            )}
          </View>

          {tripStops.length > 0 && (
            <View style={styles.kmInputCard}>
              <Text style={styles.kmCardTitle}>Possíveis paradas</Text>
              {tripStops.map((stop, index) => (
                <Text key={index} style={styles.kmCardDesc}>
                  {new Date(stop.start).toLocaleString('pt-BR')} – {new Date(stop.end).toLocaleTimeString('pt-BR')}
                  {' · '}{Math.floor((stop.end - stop.start) / 60000)} min
                </Text>
              ))}
            </View>
          )}
          {selectableWorkSegments && !areaMode && sections.length > 0 && (
            <View style={styles.kmInputCard}>
              <Text style={styles.kmCardTitle}>Trechos GPS</Text>
              <ScrollView horizontal>
                {sections.map((section, index) => (
                  <TouchableOpacity key={index} accessibilityRole="button"
                    accessibilityState={{ selected: selectedIndex === index }}
                    style={[styles.segmentButton, selectedIndex === index && { borderColor: colors.primary }]}
                    onPress={() => setSelectedIndex(index)}>
                    <Text style={styles.statLabel}>{section.points.length === 1 ? 'Ponto isolado' : 'Trecho'} {index + 1}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {selected && (
                <View accessibilityLiveRegion="polite">
                  <Text style={styles.kmCardTitle}>Detalhes · {(selectedIndex ?? 0) + 1}</Text>
                  {selected.stops.map(stop => (
                    <Text key={stop.start} style={styles.kmCardDesc}>
                      Possível parada · {Math.floor((stop.end - stop.start) / 60000)} min
                      {' · '}{new Date(stop.start).toLocaleTimeString('pt-BR')}–{new Date(stop.end).toLocaleTimeString('pt-BR')}
                    </Text>
                  ))}
                  {selected.start !== undefined && selected.end !== undefined ? (
                    <Text style={styles.kmCardDesc}>
                      Início: {new Date(selected.start).toLocaleString('pt-BR')}{'\n'}
                      Fim: {new Date(selected.end).toLocaleString('pt-BR')}
                    </Text>
                  ) : <Text style={styles.kmCardDesc}>Horários indisponíveis</Text>}
                  <Text style={styles.kmCardDesc}>
                    {selected.seconds === undefined ? 'Duração indisponível' :
                      `Duração: ${Math.floor(selected.seconds / 60)} min ${selected.seconds % 60} s`}{'\n'}
                    {selected.points.length === 1 ? 'Distância indisponível' :
                      `Distância GPS: ${selected.distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} km`}
                  </Text>
                </View>
              )}
            </View>
          )}

          {routePresentation.gapCount > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', padding: 12, marginBottom: 14, borderRadius: 10, backgroundColor: 'rgba(251,197,49,0.10)' }}>
              <Ionicons name="warning-outline" size={19} color={colors.warning} style={{ marginRight: 8, marginTop: 2 }} />
              <Text style={{ color: colors.textSecondary, flex: 1, fontSize: 13 }}>
                Possível falha de cobertura GPS em {routePresentation.gapCount} {routePresentation.gapCount === 1 ? 'trecho' : 'trechos'}.
                O mapa não liga esses pontos por uma reta. A distância medida pode estar incompleta; confira o hodômetro.
              </Text>
            </View>
          )}

          {!areaMode && routePresentation.sparseEdges.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', padding: 12, marginBottom: 14, borderRadius: 10, backgroundColor: 'rgba(251,197,49,0.10)' }}>
              <Ionicons name="warning-outline" size={19} color={colors.warning} style={{ marginRight: 8, marginTop: 2 }} />
              <Text style={{ color: colors.textSecondary, flex: 1, fontSize: 13 }}>
                {routePresentation.sparseEdges.length} trecho(s) com poucos pontos GPS, destacados em laranja.
                O caminho real pode ter curvas não registradas. A distância é estimada; confira o hodômetro.
              </Text>
            </View>
          )}

          {/* Cards de Métricas do Trajeto */}
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Ionicons name="speedometer-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.statLabel}>Km Inicial</Text>
              <Text style={styles.statValue}>{kmInicial.toLocaleString('pt-BR')} km</Text>
            </View>

            <View style={styles.statBox}>
              <Ionicons name="navigate-outline" size={18} color={colors.primary} />
              <Text style={styles.statLabel}>Distância GPS</Text>
              <Text style={[styles.statValue, { color: colors.primary }]}>
                +{distanciaGpsKm.toFixed(1)} km
              </Text>
            </View>

            <View style={styles.statBox}>
              <Ionicons name="car-outline" size={18} color={colors.accentGold} />
              <Text style={styles.statLabel}>Total Rodado</Text>
              <Text style={[styles.statValue, { color: colors.accentGold }]}>
                {readOnly && kmFinalRegistrada == null ? "—" : `${rodagemCalculada} km`}
              </Text>
            </View>
          </View>

          {/* Card de Ajuste da Km Final */}
          {!readOnly && <View style={styles.kmInputCard}>
            <View style={styles.kmCardHeader}>
              <Ionicons name="create-outline" size={20} color={colors.primary} />
              <Text style={styles.kmCardTitle}>Hodômetro Final (Painel do Carro)</Text>
            </View>

            <Text style={styles.kmCardDesc}>
              Abaixo está a Km sugerida pelo GPS. Verifique o painel do seu carro e ajuste se houver diferença:
            </Text>

            <View style={styles.inputControlsRow}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => handleAdjustKm(-1)}
                activeOpacity={0.7}
              >
                <Text style={styles.stepBtnText}>-1</Text>
              </TouchableOpacity>

              <TextInput
                style={styles.kmInput}
                value={kmFinalInput}
                onChangeText={setKmFinalInput}
                keyboardType="numeric"
                placeholderTextColor={colors.muted}
                selectTextOnFocus
              />

              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => handleAdjustKm(1)}
                activeOpacity={0.7}
              >
                <Text style={styles.stepBtnText}>+1</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.resetSuggestionBtn}
              onPress={() => setKmFinalInput(String(suggestedKm))}
            >
              <Ionicons name="refresh-outline" size={14} color={colors.primary} style={{ marginRight: 4 }} />
              <Text style={styles.resetSuggestionText}>
                Restaurar sugestão GPS ({suggestedKm} km)
              </Text>
            </TouchableOpacity>
          </View>}
          {readOnly && kmFinalRegistrada != null && (
            <View style={styles.kmInputCard}>
              <Text style={styles.kmCardTitle}>Hodômetro final registrado</Text>
              <Text style={styles.kmCardDesc}>{kmFinalRegistrada.toLocaleString('pt-BR')} km</Text>
            </View>
          )}
        </ScrollView>

        {/* Footer com Botão de Confirmação */}
        {!readOnly && <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <TouchableOpacity
            style={[styles.confirmButton, isSaving && { opacity: 0.7 }]}
            onPress={handleConfirm}
            disabled={isSaving}
            activeOpacity={0.8}
          >
            {isSaving ? (
              <ActivityIndicator color={colors.textOnPrimary} />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={22} color={colors.textOnPrimary} style={{ marginRight: 8 }} />
                <Text style={styles.confirmButtonText}>{confirmText}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    backgroundColor: colors.surface,
  },
  closeButton: {
    padding: 6,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 24,
  },
  segmentButton: { padding: 12, marginVertical: 8, marginRight: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  mapContainer: {
    height: 220,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  map: {
    width: '100%',
    height: '100%',
  },
  mapFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  mapFallbackText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 8,
  },
  mapFallbackSub: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statBox: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 4,
  },
  statValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 2,
  },
  kmInputCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kmCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  kmCardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
  },
  kmCardDesc: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  inputControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  stepBtn: {
    backgroundColor: colors.surfaceElevated,
    width: 48,
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  stepBtnText: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  kmInput: {
    flex: 1,
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
  },
  resetSuggestionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingVertical: 6,
  },
  resetSuggestionText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  footer: {
    padding: 16,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  confirmButton: {
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
  },
  confirmButtonText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: 'bold',
  },
});
