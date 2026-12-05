import React, { useState } from 'react';
import { Alert, AppState, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { editOfferMoney, formatOfferMoney } from '@/utils/offerMoney';
import { getAllSettings, saveSetting } from '@/database/services';
import { offerReader } from '@/modules/gestor-activity/src/offerReader';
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

function MoneyField({ label, value, onChange, precision, editable }: {
  label: string; value: string; onChange: (text: string) => void; precision: number; editable: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const number = value ? Number(value.replace(',', '.')) : null;
  return <View style={styles.money}>
    <Text style={styles.prefix}>R$</Text>
    <TextInput accessibilityLabel={label} keyboardType="decimal-pad" editable={editable}
      placeholder="0,00" placeholderTextColor={colors.muted}
      style={styles.input} value={editing ? value : formatOfferMoney(number, precision)}
      onFocus={() => setEditing(true)} onBlur={() => {
        if (value.endsWith(',')) onChange(value.slice(0, -1));
        setEditing(false);
      }}
      onChangeText={input => {
        const next = editOfferMoney(input, precision);
        if (next !== null) onChange(next);
      }} />
  </View>;
}

interface Props {
  fuel: string | null;
  vehicleId: number;
  historyCost: number | null;
  measuredConsumption: number;
  reserve: number;
}

export function OfferCostSettings({ vehicleId, fuel, historyCost, measuredConsumption, reserve }: Props) {
  const { dados, atualizarDados } = useData();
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
      setTarget(String(stored?.target ?? '').replace('.', ','));
      setReference(String(stored?.reference ?? '').replace('.', ','));
      setReady(true);
    }).catch(() => {
      if (active) Alert.alert('Semáforo', 'Falha ao carregar os parâmetros do veículo.');
    });
    return () => { active = false; };
  }, [key]));

  const [connected, setConnected] = useState(false);
  useFocusEffect(React.useCallback(() => {
    if (!offerReader) return;
    const reader = offerReader;
    const refresh = () => setConnected(reader.connected());
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = (foreground: boolean) => {
      clearInterval(timer);
      if (foreground) {
        refresh();
        timer = setInterval(refresh, 1500);
      }
    };
    update(AppState.currentState !== 'background');
    const sub = AppState.addEventListener('change', state => update(state === 'active'));
    return () => { clearInterval(timer); sub.remove(); };
  }, []));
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
      await atualizarDados();
      Alert.alert('Semáforo', 'Parâmetros salvos para este veículo.');
    } catch {
      Alert.alert('Semáforo', 'Falha ao salvar os parâmetros.');
    } finally { setSaving(false); }
  }
  return <View style={styles.card}>
    <Text style={styles.title}>Semáforo de ofertas</Text>
    <Text style={styles.hint}>As ofertas são avaliadas somente durante um turno de trabalho do veículo selecionado.</Text>
    {Platform.OS === 'android' && <View>
      <Text style={styles.label}>{connected ? 'Leitor do Uber Driver conectado' :
        offerReader ? 'Aguardando conexão com o serviço Android' : 'Instale o APK S3 para ativar a leitura'}</Text>
      {offerReader && <TouchableOpacity accessibilityRole="button" onPress={() => {
        Alert.alert('Leitura do Uber Driver',
          'Durante o turno, o Gestor Motorista lê preço, tempo e distância da oferta e mostra o saldo na tela. O cálculo é feito no aparelho. Você pode desativar o serviço na acessibilidade do Android.',
          [{ text: 'Voltar' }, { text: 'Abrir acessibilidade', onPress: () => offerReader?.openSettings() }]);
      }}><Text style={styles.button}>Configurar leitura no Android</Text></TouchableOpacity>}
    </View>}
    <Text style={styles.label}>Meta de saldo por hora (R$/h)</Text>
    <MoneyField label="Meta de saldo por hora em reais" value={target} onChange={setTarget} precision={2} editable={ready} />
    <Text style={styles.label}>{fields.label} de referência (R$/km, opcional)</Text>
    <Text style={styles.hint}>Use a referência enquanto o histórico for insuficiente. {fields.hint}</Text>
    <MoneyField label={fields.label + ' em reais por quilômetro'} value={reference} onChange={setReference} precision={4} editable={ready} />
    <Text style={styles.hint}>{cost ? 'Custo com provisão: R$ ' + cost.perKm.toFixed(2).replace('.', ',') +
      '/km (' + sources[cost.source] + ').' : 'Custo por km indisponível.'}</Text>
    {dados.partialEnergyPrice && <Text style={styles.hint}>Há recarga com valor pendente. A média considera apenas as recargas com valor informado.</Text>}
    <TouchableOpacity disabled={!ready || saving} onPress={save} accessibilityRole="button">
      <Text style={styles.button}>Salvar parâmetros do semáforo</Text>
    </TouchableOpacity>
  </View>;
}
const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, marginBottom: 16, gap: 8 },
  title: { color: colors.text, fontSize: 18, fontWeight: 'bold' },
  label: { color: colors.text, fontSize: 15 }, hint: { color: colors.textSecondary, lineHeight: 20 },
  money: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.inputBackground, borderRadius: 8 },
  prefix: { color: colors.text, paddingLeft: 12 },
  input: { color: colors.text, padding: 12, flex: 1 },
  button: { color: colors.accentBlue, paddingVertical: 10, fontWeight: 'bold' },
});
