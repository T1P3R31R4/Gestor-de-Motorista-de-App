import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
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

// Importação condicional para segurança no bundler/web
let MapView: any = null;
let Polyline: any = null;
let Marker: any = null;

if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default;
    Polyline = Maps.Polyline;
    Marker = Maps.Marker;
  } catch {
    // Fallback se não disponível
  }
}

export interface RouteSummaryModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (finalKm: number) => Promise<void> | void;
  kmInicial: number;
  distanciaGpsKm: number;
  routeCoordinates: { latitude: number; longitude: number }[];
  title?: string;
  confirmText?: string;
  isSaving?: boolean;
}

export default function RouteSummaryModal({
  visible,
  onClose,
  onConfirm,
  kmInicial,
  distanciaGpsKm,
  routeCoordinates,
  title = 'Resumo do Deslocamento',
  confirmText = 'Confirmar e Finalizar',
  isSaving = false,
}: RouteSummaryModalProps) {
  const insets = useSafeAreaInsets();
  const suggestedKm = Math.round(kmInicial + Math.max(distanciaGpsKm, 0));
  const [kmFinalInput, setKmFinalInput] = useState<string>(String(suggestedKm));

  useEffect(() => {
    if (visible) {
      setKmFinalInput(String(suggestedKm));
    }
  }, [visible, suggestedKm]);

  // Calcula a bounding box para enquadrar a rota percorrida no mapa
  const initialRegion = useMemo(() => {
    if (!routeCoordinates || routeCoordinates.length === 0) {
      return {
        latitude: -23.5505,
        longitude: -46.6333,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      };
    }

    let minLat = routeCoordinates[0].latitude;
    let maxLat = routeCoordinates[0].latitude;
    let minLng = routeCoordinates[0].longitude;
    let maxLng = routeCoordinates[0].longitude;

    for (const point of routeCoordinates) {
      minLat = Math.min(minLat, point.latitude);
      maxLat = Math.max(maxLat, point.latitude);
      minLng = Math.min(minLng, point.longitude);
      maxLng = Math.max(maxLng, point.longitude);
    }

    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;
    const latDelta = Math.max((maxLat - minLat) * 1.4, 0.008);
    const lngDelta = Math.max((maxLng - minLng) * 1.4, 0.008);

    return {
      latitude: midLat,
      longitude: midLng,
      latitudeDelta: latDelta,
      longitudeDelta: lngDelta,
    };
  }, [routeCoordinates]);

  const parsedFinalKm = parseInt(kmFinalInput, 10) || kmInicial;
  const rodagemCalculada = Math.max(0, parsedFinalKm - kmInicial);

  const handleAdjustKm = (delta: number) => {
    const current = parseInt(kmFinalInput, 10) || suggestedKm;
    const updated = Math.max(kmInicial, current + delta);
    setKmFinalInput(String(updated));
  };

  const handleConfirm = () => {
    const finalKmNum = parseInt(kmFinalInput, 10);
    if (!Number.isFinite(finalKmNum) || finalKmNum <= 0) {
      Alert.alert('Valor inválido', 'Por favor, informe uma quilometragem final válida.');
      return;
    }

    if (finalKmNum < kmInicial) {
      Alert.alert(
        'Quilometragem Inválida',
        `A Km final (${finalKmNum}) não pode ser menor que a Km inicial (${kmInicial}).`
      );
      return;
    }

    void onConfirm(finalKmNum);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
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
          {/* Mapa do Trajeto */}
          <View style={styles.mapContainer}>
            {Platform.OS !== 'web' && MapView && routeCoordinates.length > 0 ? (
              <MapView
                style={styles.map}
                initialRegion={initialRegion}
                showsUserLocation={false}
                showsCompass
              >
                <Polyline
                  coordinates={routeCoordinates}
                  strokeColor={colors.primary}
                  strokeWidth={4}
                />
                <Marker
                  coordinate={routeCoordinates[0]}
                  title="Início"
                  pinColor="green"
                />
                <Marker
                  coordinate={routeCoordinates[routeCoordinates.length - 1]}
                  title="Fim"
                  pinColor="red"
                />
              </MapView>
            ) : (
              <View style={styles.mapFallback}>
                <Ionicons name="map-outline" size={44} color={colors.primary} />
                <Text style={styles.mapFallbackText}>
                  {routeCoordinates.length > 0
                    ? `${routeCoordinates.length} pontos de GPS capturados`
                    : 'Trajeto registrado via odômetro'}
                </Text>
                <Text style={styles.mapFallbackSub}>
                  Distância GPS calculada: +{distanciaGpsKm.toFixed(1)} km
                </Text>
              </View>
            )}
          </View>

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
                {rodagemCalculada} km
              </Text>
            </View>
          </View>

          {/* Card de Ajuste da Km Final */}
          <View style={styles.kmInputCard}>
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
          </View>
        </ScrollView>

        {/* Footer com Botão de Confirmação */}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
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
        </View>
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
