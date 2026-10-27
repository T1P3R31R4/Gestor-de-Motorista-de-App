import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
  createVehicle,
  updateVehicle,
  VehicleRow,
} from '@/database/services';
import { maskMileage, unmaskNumeric } from '@/utils/masks';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

const COMBUSTIVEIS = [
  'Flex (Gasolina/Álcool)',
  'Gasolina',
  'Álcool (Etanol)',
  'Diesel',
  'GNV (Gás Natural)',
  'Elétrico',
  'Híbrido',
];

const VEHICLE_ICONS: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  carros: 'car-sport',
  motos: 'bicycle',
  caminhoes: 'bus',
};

type TipoVeiculo = 'carros' | 'motos' | 'caminhoes';
type FuncaoVeiculo = 'trabalho' | 'passeio';

interface FormState {
  vehicleType: TipoVeiculo;
  carFunction: FuncaoVeiculo;
  carModel: string;
  carPlate: string;
  carYear: string;
  carFuel: string;
  kmAtual: string;
  consumoEstimado: string;
}

const FORM_INICIAL: FormState = {
  vehicleType: 'carros',
  carFunction: 'trabalho',
  carModel: '',
  carPlate: '',
  carYear: '',
  carFuel: '',
  kmAtual: '',
  consumoEstimado: '10',
};

function vehicleToForm(v: VehicleRow): FormState {
  return {
    vehicleType: (v.vehicle_type as TipoVeiculo) ?? 'carros',
    carFunction: (v.car_function as FuncaoVeiculo) ?? 'trabalho',
    carModel: v.car_model ?? '',
    carPlate: v.car_plate ?? '',
    carYear: v.car_year ?? '',
    carFuel: v.car_fuel ?? '',
    kmAtual: v.km_atual > 0 ? String(v.km_atual) : '',
    consumoEstimado: v.consumo_estimado ? String(v.consumo_estimado) : '10',
  };
}

export default function GaragemScreen() {
  const { listaVeiculos, veiculoAtivo, mudarVeiculoAtivo, atualizarDados } = useData();

  const [modalVisible, setModalVisible] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleRow | null>(null);
  const [form, setForm] = useState<FormState>(FORM_INICIAL);
  const [saving, setSaving] = useState(false);
  const [showFuelPicker, setShowFuelPicker] = useState(false);

  useFocusEffect(
    useCallback(() => {
      atualizarDados();
    }, [atualizarDados])
  );

  const abrirModalNovo = () => {
    setEditingVehicle(null);
    setForm(FORM_INICIAL);
    setModalVisible(true);
  };

  const abrirModalEditar = (v: VehicleRow) => {
    setEditingVehicle(v);
    setForm(vehicleToForm(v));
    setModalVisible(true);
  };

  const handleSalvar = async () => {
    if (!form.carModel.trim()) {
      Alert.alert('Atenção', 'Informe o modelo do veículo.');
      return;
    }
    if (!form.carFuel) {
      Alert.alert('Atenção', 'Selecione o combustível.');
      return;
    }
    const kmNum = parseInt(unmaskNumeric(form.kmAtual).toString(), 10) || 0;
    const consumoNum = parseMoney(form.consumoEstimado, 10);

    setSaving(true);
    try {
      if (editingVehicle) {
        await updateVehicle(editingVehicle.id, {
          vehicle_type: form.vehicleType,
          car_function: form.carFunction,
          car_model: form.carModel,
          car_plate: form.carPlate || undefined,
          car_year: form.carYear || undefined,
          car_fuel: form.carFuel,
          km_atual: kmNum,
          consumo_estimado: consumoNum,
        });
      } else {
        await createVehicle({
          vehicleType: form.vehicleType,
          carFunction: form.carFunction,
          carModel: form.carModel,
          carPlate: form.carPlate || undefined,
          carYear: form.carYear || undefined,
          carFuel: form.carFuel,
          kmAtual: kmNum,
          consumoEstimado: consumoNum,
          seedUnknownHistory: true,
        });
      }
      await atualizarDados();
      setModalVisible(false);
      Alert.alert('Sucesso', editingVehicle ? 'Veículo atualizado! 🚘' : 'Veículo adicionado à garagem! 🎉');
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível salvar o veículo.');
    } finally {
      setSaving(false);
    }
  };

  const handleAtivar = async (v: VehicleRow) => {
    if (v.id === veiculoAtivo?.id) return;
    await mudarVeiculoAtivo(v.id);
  };

  const setF = (key: keyof FormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Minha Garagem</Text>
          <Text style={styles.subtitle}>
            {listaVeiculos.length} veículo{listaVeiculos.length !== 1 ? 's' : ''} cadastrado{listaVeiculos.length !== 1 ? 's' : ''}
          </Text>
        </View>
        <TouchableOpacity style={styles.addButton} onPress={abrirModalNovo}>
          <Ionicons name="add" size={24} color={colors.textOnPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {listaVeiculos.length === 0 && (
          <View style={styles.emptyBox}>
            <Ionicons name="car-sport-outline" size={48} color={colors.muted} />
            <Text style={styles.emptyText}>Nenhum veículo cadastrado.</Text>
            <Text style={styles.emptyHint}>Toque no "+" para adicionar.</Text>
          </View>
        )}
        {listaVeiculos.map((v) => {
          const isActive = v.id === veiculoAtivo?.id;
          const iconName = VEHICLE_ICONS[v.vehicle_type] ?? 'car-sport';
          const label = v.car_model ?? v.car_plate ?? `Veículo #${v.id}`;
          const sub = [v.car_plate, v.car_year, v.car_fuel].filter(Boolean).join(' · ');
          return (
            <View key={v.id} style={[styles.card, isActive && styles.cardActive]}>
              <View style={styles.cardLeft}>
                <View style={[styles.iconBox, isActive && styles.iconBoxActive]}>
                  <Ionicons name={iconName} size={28} color={isActive ? colors.textOnPrimary : colors.textSecondary} />
                </View>
                <View style={styles.cardInfo}>
                  <View style={styles.cardTitleRow}>
                    <Text style={[styles.cardName, isActive && styles.cardNameActive]} numberOfLines={1}>
                      {label}
                    </Text>
                    {isActive && (
                      <View style={styles.activeBadge}>
                        <Text style={styles.activeBadgeText}>ATIVO</Text>
                      </View>
                    )}
                  </View>
                  {sub ? <Text style={styles.cardSub} numberOfLines={1}>{sub}</Text> : null}
                  <Text style={styles.cardFuncao}>
                    {v.car_function === 'trabalho' ? '💼 Trabalho' : '🚗 Passeio'} · {v.km_atual.toLocaleString('pt-BR')} km
                  </Text>
                </View>
              </View>
              <View style={styles.cardActions}>
                {!isActive && (
                  <TouchableOpacity style={styles.ativarBtn} onPress={() => handleAtivar(v)}>
                    <Text style={styles.ativarBtnText}>Ativar</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.editBtn} onPress={() => abrirModalEditar(v)}>
                  <Ionicons name="pencil-outline" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {/* Modal de edição/criação */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <Pressable style={styles.backdrop} onPress={() => setModalVisible(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheetWrapper}>
            <Pressable style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>{editingVehicle ? 'Editar Veículo' : 'Novo Veículo'}</Text>
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                {/* Tipo */}
                <Text style={styles.label}>Tipo de veículo</Text>
                <View style={styles.typeRow}>
                  {(['carros', 'motos', 'caminhoes'] as TipoVeiculo[]).map((tipo) => (
                    <TouchableOpacity
                      key={tipo}
                      style={[styles.typeBtn, form.vehicleType === tipo && styles.typeBtnActive]}
                      onPress={() => setF('vehicleType')(tipo)}
                    >
                      <Text style={[styles.typeBtnText, form.vehicleType === tipo && styles.typeBtnTextActive]}>
                        {tipo === 'carros' ? 'Carro' : tipo === 'motos' ? 'Moto' : 'Caminhão'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Função */}
                <Text style={styles.label}>Função</Text>
                <View style={styles.typeRow}>
                  {(['trabalho', 'passeio'] as FuncaoVeiculo[]).map((fn) => (
                    <TouchableOpacity
                      key={fn}
                      style={[styles.typeBtn, form.carFunction === fn && styles.typeBtnActive]}
                      onPress={() => setF('carFunction')(fn)}
                    >
                      <Text style={[styles.typeBtnText, form.carFunction === fn && styles.typeBtnTextActive]}>
                        {fn === 'trabalho' ? 'Trabalho / App' : 'Só Passeio'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Modelo *</Text>
                <TextInput
                  style={styles.input}
                  value={form.carModel}
                  onChangeText={setF('carModel')}
                  placeholder="Ex: Onix Plus 1.0 Turbo"
                  placeholderTextColor={colors.muted}
                />

                <Text style={styles.label}>Placa</Text>
                <TextInput
                  style={styles.input}
                  value={form.carPlate}
                  onChangeText={(t) => setF('carPlate')(t.toUpperCase())}
                  placeholder="Ex: ABC-1234"
                  placeholderTextColor={colors.muted}
                  maxLength={8}
                  autoCapitalize="characters"
                />

                <Text style={styles.label}>Ano</Text>
                <TextInput
                  style={styles.input}
                  value={form.carYear}
                  onChangeText={setF('carYear')}
                  keyboardType="numeric"
                  placeholder="Ex: 2023"
                  placeholderTextColor={colors.muted}
                  maxLength={4}
                />

                <Text style={styles.label}>Combustível *</Text>
                <TouchableOpacity style={styles.selectInput} onPress={() => setShowFuelPicker(true)}>
                  <Text style={form.carFuel ? styles.selectText : styles.placeholderText}>
                    {form.carFuel || 'Selecione o combustível'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
                </TouchableOpacity>

                <Text style={styles.label}>Quilometragem atual</Text>
                <TextInput
                  style={styles.input}
                  value={form.kmAtual}
                  onChangeText={(t) => setF('kmAtual')(maskMileage(t))}
                  keyboardType="numeric"
                  placeholder="Ex: 45.000"
                  placeholderTextColor={colors.muted}
                />

                <Text style={styles.label}>Consumo estimado (Km/L)</Text>
                <TextInput
                  style={styles.input}
                  value={form.consumoEstimado}
                  onChangeText={setF('consumoEstimado')}
                  keyboardType="decimal-pad"
                  placeholder="10"
                  placeholderTextColor={colors.muted}
                />

                <TouchableOpacity
                  style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                  onPress={handleSalvar}
                  disabled={saving}
                >
                  <Text style={styles.saveBtnText}>
                    {saving ? 'SALVANDO...' : editingVehicle ? 'SALVAR ALTERAÇÕES' : 'ADICIONAR VEÍCULO'}
                  </Text>
                </TouchableOpacity>
                <View style={{ height: 20 }} />
              </ScrollView>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      {/* Picker combustível */}
      <Modal visible={showFuelPicker} animationType="fade" transparent onRequestClose={() => setShowFuelPicker(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowFuelPicker(false)}>
          <View style={styles.fuelPicker}>
            <Text style={styles.sheetTitle}>Combustível</Text>
            {COMBUSTIVEIS.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.fuelOption, form.carFuel === c && styles.fuelOptionActive]}
                onPress={() => {
                  setF('carFuel')(c);
                  setShowFuelPicker(false);
                }}
              >
                <Text style={[styles.fuelOptionText, form.carFuel === c && styles.fuelOptionTextActive]}>{c}</Text>
                {form.carFuel === c && <Ionicons name="checkmark" size={18} color={colors.primary} />}
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  title: { color: colors.text, fontSize: 26, fontWeight: 'bold' },
  subtitle: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  addButton: {
    backgroundColor: colors.primary,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  emptyBox: { alignItems: 'center', paddingVertical: 60, gap: 8 },
  emptyText: { color: colors.muted, fontSize: 16 },
  emptyHint: { color: colors.muted, fontSize: 13 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardActive: { borderColor: colors.primary, backgroundColor: colors.primary + '12' },
  cardLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: { backgroundColor: colors.primary },
  cardInfo: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardName: { color: colors.text, fontSize: 15, fontWeight: 'bold', flex: 1 },
  cardNameActive: { color: colors.primary },
  activeBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activeBadgeText: { color: colors.textOnPrimary, fontSize: 9, fontWeight: 'bold' },
  cardSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  cardFuncao: { color: colors.muted, fontSize: 12, marginTop: 3 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 8 },
  ativarBtn: {
    backgroundColor: colors.primary + '22',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  ativarBtnText: { color: colors.primary, fontSize: 12, fontWeight: 'bold' },
  editBtn: {
    backgroundColor: colors.inputBackground,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheetWrapper: { justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '92%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  sheetTitle: { color: colors.text, fontSize: 20, fontWeight: 'bold', marginBottom: 16, textAlign: 'center' },
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 10,
    padding: 13,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  typeBtnText: { color: colors.textSecondary, fontSize: 13, fontWeight: 'bold' },
  typeBtnTextActive: { color: colors.textOnPrimary },
  selectInput: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 13,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectText: { color: colors.text, fontSize: 15 },
  placeholderText: { color: colors.muted, fontSize: 15 },
  saveBtn: {
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  saveBtnText: { color: colors.textOnPrimary, fontSize: 15, fontWeight: 'bold' },
  fuelPicker: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    margin: 20,
  },
  fuelOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  fuelOptionActive: {},
  fuelOptionText: { color: colors.text, fontSize: 15 },
  fuelOptionTextActive: { color: colors.primary, fontWeight: 'bold' },
});
