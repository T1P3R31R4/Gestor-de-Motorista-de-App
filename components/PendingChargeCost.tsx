import { colors } from '@/constants/AppColors';
import { settleCharge } from '@/database/services';
import React, { useState } from 'react';
import { Alert, Text, TextInput, TouchableOpacity, View } from 'react-native';

export function PendingChargeCost({ id, onSaved }: { id: number; onSaved: () => Promise<void> }) {
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!/^\d+([.,]\d{1,2})?$/.test(value.trim())) {
      Alert.alert('Informe o total pago ou zero para uma recarga gratuita.');
      return;
    }
    setSaving(true);
    try {
      await settleCharge(id, Number(value.replace(',', '.')));
      await onSaved();
    } catch {
      Alert.alert('Não foi possível atualizar o valor da recarga.');
    } finally { setSaving(false); }
  }
  return <View style={{ padding: 12 }}>
    <TextInput accessibilityLabel="Total da recarga em reais" placeholder="Total em R$ (0 se gratuita)"
      placeholderTextColor={colors.muted} style={{ color: colors.text, padding: 8 }}
      keyboardType="decimal-pad" value={value} onChangeText={setValue} />
    <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={save}>
      <Text style={{ color: colors.primary, padding: 8 }}>Salvar valor da recarga</Text>
    </TouchableOpacity>
  </View>;
}
