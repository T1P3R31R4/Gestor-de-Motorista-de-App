import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { insertEnergyLog } from '@/database/services';
import { logger } from '@/utils/logger';
import { energyChoices, energyUnits, type Energy } from '@/utils/vehicleEnergy';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';

function Choice({ values, value, onChange }: { values: readonly string[]; value: string; onChange: (v: string) => void }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 }}>
    {values.map(option => <TouchableOpacity key={option} accessibilityRole="radio"
      accessibilityState={{ checked: value === option }} onPress={() => onChange(option)}
      style={{ padding: 10, borderWidth: 1, borderColor: option === value ? colors.primary : colors.border }}>
      <Text style={{ color: colors.text }}>{option}</Text>
    </TouchableOpacity>)}
  </View>;
}

function decimal(text: string): number {
  return /^\d+(?:[,.]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : NaN;
}

export default function AbastecerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { atualizarDados, dados, veiculoAtivo } = useData();
  const choices = energyChoices(veiculoAtivo?.car_fuel);
  const [source, setSource] = useState<Energy>(choices[0]);
  const [site, setSite] = useState('Casa');
  const [payment, setPayment] = useState('Pago');
  const [km, setKm] = useState('');
  const [quantity, setQuantity] = useState('');
  const [amount, setAmount] = useState('');
  const [full, setFull] = useState(true);
  const [saving, setSaving] = useState(false);
  const lock = React.useRef(false);
  const electric = source === 'Eletricidade';
  useEffect(() => {
    setSource(energyChoices(veiculoAtivo?.car_fuel)[0]);
    setKm(String(dados.kmAtual));
    setQuantity(''); setAmount(''); setPayment('Pago'); setFull(true);
  }, [veiculoAtivo?.id, veiculoAtivo?.car_fuel, dados.kmAtual]);
  const volume = decimal(quantity);
  const total = electric && payment === 'Gratuita' ? 0 : electric && payment === 'Ainda não sei' ? null : decimal(amount);
  const validTotal = total === null || (Number.isFinite(total) && (total > 0 || (electric && payment === 'Gratuita')));
  const save = async () => {
    if (lock.current) return;
    const odometer = Number(km);
    if (!veiculoAtivo || !choices.includes(source) || !/^\d+$/.test(km) || !Number.isSafeInteger(odometer) ||
      odometer < dados.kmAtual || !(volume > 0) || !Number.isFinite(volume) || !validTotal) {
      Alert.alert('Confira os dados', 'Verifique a quantidade, o valor e o hodômetro do veículo.');
      return;
    }
    lock.current = true; setSaving(true);
    try {
      await insertEnergyLog(veiculoAtivo.id, new Date().toISOString(), odometer, source, volume, total,
        electric ? site : null, !electric && full);
      await atualizarDados();
      router.back();
    } catch (error) {
      logger.error({ context: 'Energia.salvar', message: 'Falha ao registrar energia.', error });
      Alert.alert('Falha ao salvar', error instanceof Error ? error.message : 'Tente novamente.');
    } finally { lock.current = false; setSaving(false); }
  };
  return <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
    <View style={styles.header}><Text style={styles.title}>{electric ? 'Nova recarga' : 'Novo abastecimento'}</Text>
      <Text style={styles.subtitle}>{veiculoAtivo?.car_model}</Text></View>
    <View style={styles.card}>
      <Text style={styles.label}>Energia utilizada</Text>
      <Choice values={choices} value={source} onChange={v => { setSource(v as Energy); setQuantity(''); setAmount(''); setPayment('Pago'); }} />
      <Text style={styles.label}>Hodômetro (km)</Text>
      <TextInput style={styles.input} value={km} onChangeText={setKm} keyboardType="number-pad" />
      <Text style={styles.label}>Quantidade ({energyUnits[source]})</Text>
      <TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" />
      {electric && <>
        <Text style={styles.label}>Local da recarga</Text>
        <Choice values={['Casa','Trabalho','Eletroposto','Outro']} value={site} onChange={setSite} />
        <Text style={styles.label}>Custo da sessão</Text>
        <Choice values={['Pago','Gratuita','Ainda não sei']} value={payment} onChange={setPayment} />
      </>}
      {(!electric || payment === 'Pago') && <>
        <Text style={styles.label}>Total pago (R$)</Text>
        <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      </>}
      {total !== null && validTotal && volume > 0 && <Text style={styles.infoLabel}>R$ {(total / volume).toFixed(3)} / {energyUnits[source]}</Text>}
      {!electric && <View style={styles.switchRow}><Text style={styles.switchLabel}>Tanque cheio</Text>
        <Switch value={full} onValueChange={setFull} /></View>}
    </View>
    <TouchableOpacity style={styles.button} disabled={saving} onPress={save}><Text style={styles.buttonText}>{saving ? 'Salvando…' : 'Salvar registro'}</Text></TouchableOpacity>
    <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()}><Text style={styles.cancelText}>Cancelar</Text></TouchableOpacity>
  </ScrollView>;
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
  card: {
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
  row: {
    flexDirection: 'row',
  },
  inputHalf: {
    flex: 1,
  },
  infoBox: {
    backgroundColor: colors.surfaceElevated,
    padding: 15,
    borderRadius: 8,
    marginBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoLabel: {
    color: colors.textSecondary,
  },
  infoValue: {
    color: colors.primary,
    fontWeight: 'bold',
    fontSize: 18,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  switchLabel: {
    color: colors.text,
    fontSize: 18,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 12,
    fontStyle: 'italic',
  },
  button: {
    backgroundColor: colors.warning,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 15,
  },
  buttonText: {
    color: colors.textOnPrimary,
    fontSize: 18,
    fontWeight: 'bold',
  },
  cancelButton: {
    alignItems: 'center',
    padding: 10,
  },
  cancelText: {
    color: colors.textSecondary,
    fontSize: 16,
  },
});