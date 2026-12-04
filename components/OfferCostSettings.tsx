import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { colors } from '@/constants/AppColors';
import { getAllSettings, saveSetting } from '@/database/services';
import { offerCost, readOfferNumber } from '@/utils/offerSignal';

import { normalizeFuelCode } from '@/constants/maintenancePlans';

function referenceFields(fuel: string | null) {
  switch (normalizeFuelCode(fuel)) {
    case 'eletrico':
      return { label: 'Custo de recarga', hint: 'Multiplique o preço do kWh pelo consumo em kWh/100 km e divida por 100.' };
    case 'gnv':
      return { label: 'Custo de combustível', hint: 'Para GNV, divida o preço do m³ pelo consumo em km/m³. Se também usar combustível líquido, some os gastos de um período e divida pelos km rodados nele.' };
    case 'hibrido':
      return { label: 'Custo de abastecimentos e recargas', hint: 'Some o que gastou com combustível e recargas no mesmo período e divida pelos km rodados nele.' };
    default:
      return { label: 'Custo de combustível', hint: 'Divida o preço do litro pelo consumo em km/L. Por exemplo, R$ 6,00/L a 12 km/L corresponde a R$ 0,50/km.' };
  }
}

interface Props {
  fuel: string | null;
  vehicleId: number;
  historyCost: number | null;
  measuredConsumption: number;
  reserve: number;
}

export function OfferCostSettings({ vehicleId, fuel, historyCost, measuredConsumption, reserve }: Props) {
  const [target, setTarget] = useState('');
  const [reference, setReference] = useState('');
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const key = 'offer_preferences_' + vehicleId;
  useFocusEffect(React.useCallback(() => {
    let active = true;
    setReady(false);
    getAllSettings().then(settings => {
      if (!active) return;
      const stored = JSON.parse(settings[key] || '{}');
      setTarget(String(stored?.target ?? ''));
      setReference(String(stored?.reference ?? ''));
      setReady(true);
    }).catch(() => {
      if (active) Alert.alert('Semáforo', 'Falha ao carregar os parâmetros do veículo.');
    });
    return () => { active = false; };
  }, [key]));

  const fields = referenceFields(fuel);
  const cost = offerCost(historyCost, measuredConsumption, readOfferNumber(reference), reserve);
  const sources = { referencia: 'referência inicial', consumo_estimado: 'preço registrado e consumo estimado',
    consumo_medido: 'preço registrado e consumo medido' };
  async function save() {
    const hourly = readOfferNumber(target);
    const energy = readOfferNumber(reference);
    if (hourly === null || hourly < 0.01 || !/^\d+(?:[.,]\d{1,2})?$/.test(target.trim()) || (reference.trim() && energy === null)) {
      Alert.alert('Semáforo', 'Informe uma meta de pelo menos R$ 0,01/h e uma referência positiva, se preenchida.');
      return;
    }
    setSaving(true);
    try {
      await saveSetting(key, JSON.stringify({ target: hourly, reference: energy }));
      Alert.alert('Semáforo', 'Parâmetros salvos para este veículo.');
    } catch {
      Alert.alert('Semáforo', 'Falha ao salvar os parâmetros.');
    } finally { setSaving(false); }
  }
  return <View style={styles.card}>
    <Text style={styles.title}>Semáforo de ofertas</Text>
    <Text style={styles.hint}>As ofertas são avaliadas somente durante um turno de trabalho do veículo selecionado.</Text>
    <Text style={styles.label}>Meta de saldo por hora (R$/h)</Text>
    <TextInput accessibilityLabel="Meta de saldo por hora" keyboardType="decimal-pad" editable={ready}
      style={styles.input} value={target} onChangeText={setTarget} />
    <Text style={styles.label}>{fields.label} de referência (R$/km, opcional)</Text>
    <Text style={styles.hint}>Use a referência enquanto o histórico for insuficiente. {fields.hint}</Text>
    <TextInput accessibilityLabel={fields.label + ' de referência por quilômetro'} keyboardType="decimal-pad" editable={ready}
      style={styles.input} value={reference} onChangeText={setReference} />
    <Text style={styles.hint}>{cost ? 'Custo com provisão: R$ ' + cost.perKm.toFixed(2).replace('.', ',') +
      '/km (' + sources[cost.source] + ').' : 'Custo por km indisponível.'}</Text>
    <TouchableOpacity disabled={!ready || saving} onPress={save} accessibilityRole="button">
      <Text style={styles.button}>Salvar parâmetros do semáforo</Text>
    </TouchableOpacity>
  </View>;
}
const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, marginBottom: 16, gap: 8 },
  title: { color: colors.text, fontSize: 18, fontWeight: 'bold' },
  label: { color: colors.text, fontSize: 15 }, hint: { color: colors.textSecondary, lineHeight: 20 },
  input: { backgroundColor: colors.inputBackground, color: colors.text, borderRadius: 8, padding: 12 },
  button: { color: colors.accentBlue, paddingVertical: 10, fontWeight: 'bold' },
});
