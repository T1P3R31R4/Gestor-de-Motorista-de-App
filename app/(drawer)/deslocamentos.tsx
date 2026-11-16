import { colors } from '@/constants/AppColors';
import {
  getShiftById,
  getTripHistoryCount,
  getTripHistoryPage,
  listVehicles,
  type ShiftRow,
  type TripHistoryFilter,
  type VehicleRow,
} from '@/database/services';
import ClassifyPendingShiftModal from '@/components/ClassifyPendingShiftModal';
import RouteSummaryModal from '@/components/RouteSummaryModal';
import { gpsDistanceKm } from '@/utils/gpsTrackEngine';
import { odometerDelta, tripDurationMinutes, tripStatusLabel } from '@/utils/tripHistoryRules';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const PAGE_SIZE = 30;
const FILTERS: { value: TripHistoryFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'pending', label: 'Pendentes' },
  { value: 'completed', label: 'Concluídos' },
  { value: 'recording', label: 'Em andamento' },
  { value: 'discarded', label: 'Descartados' },
];

type RoutePoint = { latitude: number; longitude: number; timestamp?: number };

const formatDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Data indisponível';
};

export default function DeslocamentosScreen() {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<TripHistoryFilter>('all');
  const [rows, setRows] = useState<ShiftRow[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [classifyVisible, setClassifyVisible] = useState(false);
  const [classifyShiftId, setClassifyShiftId] = useState<number | null>(null);
  const [mapShift, setMapShift] = useState<ShiftRow | null>(null);
  const [mapCoords, setMapCoords] = useState<RoutePoint[]>([]);
  const [mapDistance, setMapDistance] = useState(0);

  const load = useCallback(async (selectedFilter: TripHistoryFilter = filter) => {
    setLoading(true);
    try {
      const [nextRows, count, nextVehicles] = await Promise.all([
        getTripHistoryPage(selectedFilter, PAGE_SIZE, 0),
        getTripHistoryCount(selectedFilter),
        listVehicles(),
      ]);
      setRows(nextRows);
      setTotal(count);
      setVehicles(nextVehicles);
    } catch {
      Alert.alert('Histórico indisponível', 'Não foi possível consultar os deslocamentos.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const changeFilter = (next: TripHistoryFilter) => {
    if (filter === next) return;
    setFilter(next);
  };

  const loadMore = async () => {
    if (loading || loadingMore || rows.length >= total) return;
    setLoadingMore(true);
    try {
      const next = await getTripHistoryPage(filter, PAGE_SIZE, rows.length);
      setRows((old) => [...old, ...next.filter((item) => !old.some((existing) => existing.id === item.id))]);
    } catch {
      Alert.alert('Erro', 'Não foi possível carregar mais deslocamentos.');
    } finally {
      setLoadingMore(false);
    }
  };

  const previewMap = async (summary: ShiftRow) => {
    try {
      const full = await getShiftById(summary.id);
      if (!full) throw new Error('Registro não encontrado');
      let points: RoutePoint[] = [];
      try {
        const parsed: unknown = JSON.parse(full.route_polyline || '[]');
        if (Array.isArray(parsed)) {
          points = parsed.filter((item): item is RoutePoint =>
            item !== null && typeof item === 'object' &&
            Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
        }
      } catch { /* Dados legados podem não conter polyline. */ }
      if (!points.length) {
        Alert.alert('Sem trajeto disponível', 'Este registro não possui pontos GPS válidos para exibir no mapa.');
        return;
      }
      setMapCoords(points);
      setMapDistance(gpsDistanceKm(points, true));
      setMapShift(full);
    } catch {
      Alert.alert('Erro', 'Não foi possível carregar o mapa deste deslocamento.');
    }
  };

  const renderItem = ({ item }: { item: ShiftRow }) => {
    const vehicle = vehicles.find((v) => v.id === item.veiculo_id);
    const km = odometerDelta(item.start_km, item.end_km);
    const duration = tripDurationMinutes(item.start_time, item.end_time);
    const isPending = item.lifecycle_state === 'pending_review';
    const statusColor = isPending ? colors.warning : item.lifecycle_state === 'completed' ? colors.primary : colors.textSecondary;
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.date}>{formatDate(item.start_time)}</Text>
          <Text style={[styles.status, { color: statusColor }]}>{tripStatusLabel(item.lifecycle_state)}</Text>
        </View>
        <Text style={styles.vehicle} numberOfLines={1}>{vehicle?.car_model || 'Veículo não identificado'}</Text>
        <Text style={styles.detail}>
          {item.capture_mode === 'automatic' ? 'Automático' : item.capture_mode === 'manual' ? 'Manual' : 'Registro anterior'}
          {' · '}{item.car_function === 'trabalho' ? 'Trabalho' : item.car_function === 'passeio' ? 'Passeio' : 'Não classificado'}
        </Text>
        <Text style={styles.detail}>
          {km != null ? `${km.toLocaleString('pt-BR')} km (hodômetro)` : 'Km ainda não confirmada'}
          {' · '}{duration != null ? `${duration} min` : 'Em aberto'}
        </Text>
        <View style={styles.actions}>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => { void previewMap(item); }}>
            <Ionicons name="map-outline" size={18} color={colors.primary} />
            <Text style={styles.secondaryText}>Ver mapa</Text>
          </TouchableOpacity>
          {isPending && (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => { setClassifyShiftId(item.id); setClassifyVisible(true); }}>
              <Text style={styles.primaryText}>Classificar</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Meus deslocamentos</Text>
      <Text style={styles.subtitle}>{total} registro(s) · histórico de viagens individuais</Text>
      {/* Barra com altura própria: a FlatList não deve comprimir os rótulos dos filtros. */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filters}>
          {FILTERS.map((f) => (
            <TouchableOpacity key={f.value} onPress={() => changeFilter(f.value)} style={[styles.filter, filter === f.value && styles.filterActive]}>
              <Text style={[styles.filterText, filter === f.value && styles.filterTextActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 36 }} color={colors.primary} />
      ) : (
        <FlatList
          style={styles.historyList}
          data={rows}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 24, paddingHorizontal: 16 }}
          onEndReached={() => { void loadMore(); }}
          onEndReachedThreshold={0.25}
          ListEmptyComponent={<View style={styles.empty}><Ionicons name="car-outline" size={42} color={colors.mutedLight} /><Text style={styles.emptyText}>Nenhum deslocamento neste filtro.</Text></View>}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.primary} /> : undefined}
        />
      )}
      <ClassifyPendingShiftModal
        visible={classifyVisible}
        initialShiftId={classifyShiftId}
        onClose={() => { setClassifyVisible(false); void load(); }}
        onClassified={() => { void load(); }}
      />
      <RouteSummaryModal
        visible={mapShift != null}
        title="Trajeto do deslocamento"
        onClose={() => { setMapShift(null); setMapCoords([]); }}
        onConfirm={() => undefined}
        readOnly
        kmInicial={mapShift?.start_km ?? 0}
        kmFinalRegistrada={mapShift?.end_km}
        distanciaGpsKm={mapDistance}
        routeCoordinates={mapCoords}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  title: { color: colors.text, fontSize: 25, fontWeight: 'bold', marginHorizontal: 16, marginTop: 22 },
  subtitle: { color: colors.textSecondary, fontSize: 13, marginHorizontal: 16, marginTop: 8, marginBottom: 14 },
  // Reservar altura estável evita recorte dos textos quando há itens na FlatList.
  filterBar: { height: 64, flexShrink: 0, marginBottom: 10 },
  filterScroll: { flex: 1 },
  filters: { alignItems: 'center', paddingHorizontal: 16, gap: 8 },
  filter: { borderWidth: 1, borderColor: colors.border, minHeight: 44, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 13, borderRadius: 22 },
  filterActive: { borderColor: colors.primary, backgroundColor: colors.primary + '22' },
  filterText: { color: colors.textSecondary, fontWeight: '600', includeFontPadding: true, textAlignVertical: 'center' },
  historyList: { flex: 1 },
  filterTextActive: { color: colors.primary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: 15, padding: 16, marginBottom: 12 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  date: { color: colors.text, fontWeight: 'bold', fontSize: 15, flexShrink: 1 },
  status: { fontSize: 12, fontWeight: 'bold' },
  vehicle: { color: colors.text, marginTop: 12, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.textSecondary, marginTop: 7, fontSize: 13 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 15, flexWrap: 'wrap' },
  secondaryBtn: { borderColor: colors.primary, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  secondaryText: { color: colors.primary, fontWeight: 'bold' },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 11 },
  primaryText: { color: colors.textOnPrimary, fontWeight: 'bold' },
  empty: { justifyContent: 'center', alignItems: 'center', marginTop: 70, gap: 12 },
  emptyText: { color: colors.textSecondary, fontSize: 15 },
});
