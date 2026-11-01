import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const VEHICLE_ICONS: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  carros: 'car-sport-outline',
  motos: 'bicycle-outline',
  caminhoes: 'bus-outline',
};

export default function VehicleSelector() {
  const { veiculoAtivo, listaVeiculos, mudarVeiculoAtivo } = useData();
  const [modalVisible, setModalVisible] = useState(false);

  if (!veiculoAtivo || listaVeiculos.length <= 1) {
    if (!veiculoAtivo) return null;
    const iconName = VEHICLE_ICONS[veiculoAtivo.vehicle_type] ?? 'car-sport-outline';
    return (
      <View style={styles.singleVehicle}>
        <Ionicons name={iconName} size={16} color={colors.textSecondary} />
        <Text style={styles.singleVehicleText} numberOfLines={1}>
          {veiculoAtivo.car_model ?? veiculoAtivo.car_plate ?? 'Veículo'}
        </Text>
      </View>
    );
  }

  const iconName = VEHICLE_ICONS[veiculoAtivo.vehicle_type] ?? 'car-sport-outline';
  const label = veiculoAtivo.car_model ?? veiculoAtivo.car_plate ?? 'Veículo';

  return (
    <>
      <TouchableOpacity
        style={styles.selectorButton}
        onPress={() => setModalVisible(true)}
        activeOpacity={0.7}
      >
        <Ionicons name={iconName} size={16} color={colors.primary} />
        <Text style={styles.selectorLabel} numberOfLines={1}>{label}</Text>
        <Ionicons name="chevron-down" size={14} color={colors.primary} />
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setModalVisible(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Selecionar Veículo</Text>
            {listaVeiculos.map((v) => {
              const isActive = v.id === veiculoAtivo.id;
              const vIcon = VEHICLE_ICONS[v.vehicle_type] ?? 'car-sport-outline';
              const vLabel = v.car_model ?? v.car_plate ?? `Veículo #${v.id}`;
              const vSub = [v.car_plate, v.car_year].filter(Boolean).join(' · ');
              return (
                <TouchableOpacity
                  key={v.id}
                  style={[styles.vehicleRow, isActive && styles.vehicleRowActive]}
                  onPress={async () => {
                    setModalVisible(false);
                    if (!isActive) await mudarVeiculoAtivo(v.id);
                  }}
                  activeOpacity={0.7}
                >
                  <View style={[styles.vehicleIcon, isActive && styles.vehicleIconActive]}>
                    <Ionicons name={vIcon} size={22} color={isActive ? colors.textOnPrimary : colors.textSecondary} />
                  </View>
                  <View style={styles.vehicleInfo}>
                    <Text style={[styles.vehicleName, isActive && styles.vehicleNameActive]}>{vLabel}</Text>
                    {vSub ? <Text style={styles.vehicleSub}>{vSub}</Text> : null}
                    <Text style={styles.vehicleFuncao}>
                      {v.car_function === 'trabalho' ? '💼 Trabalho' : '🚗 Passeio'}
                    </Text>
                  </View>
                  {isActive && (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  singleVehicle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: 8,
    maxWidth: 130,
    flexShrink: 1,
  },
  singleVehicleText: {
    color: colors.textSecondary,
    fontSize: 12,
    flexShrink: 1,
  },
  selectorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: 8,
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primary + '55',
    maxWidth: 140,
    flexShrink: 1,
  },
  selectorLabel: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: 'bold',
    flexShrink: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
    gap: 8,
  },
  sheetTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  vehicleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  vehicleRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + '18',
  },
  vehicleIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleIconActive: {
    backgroundColor: colors.primary,
  },
  vehicleInfo: {
    flex: 1,
    gap: 2,
  },
  vehicleName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold',
  },
  vehicleNameActive: {
    color: colors.primary,
  },
  vehicleSub: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  vehicleFuncao: {
    color: colors.muted,
    fontSize: 12,
  },
});
