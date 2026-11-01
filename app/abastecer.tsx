import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { insertFuelLog } from '@/database/services';
import { logger } from '@/utils/logger';
import { parseMoney } from '@/utils/parseMoney';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function AbastecerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { atualizarDados, dados } = useData();

  const [kmAtual, setKmAtual] = useState('');
  const [litros, setLitros] = useState('');
  const [valorTotal, setValorTotal] = useState('');
  const [tanqueCheio, setTanqueCheio] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setKmAtual(dados.kmAtual.toString());
  }, [dados.kmAtual]);

  const getPrecoPorLitro = () => {
    const l = parseMoney(litros);
    const v = parseMoney(valorTotal);
    if (!l || !v) return "0.00";
    return (v / l).toFixed(3);
  };

  const handleSalvar = async () => {
    if (!litros || !valorTotal || !kmAtual) {
      Alert.alert("Erro", "Preencha todos os campos.");
      return;
    }

    setSalvando(true);

    try {
      const litrosNum = parseMoney(litros);
      const totalNum = parseMoney(valorTotal);
      if (litrosNum <= 0) {
        Alert.alert('Erro', 'Litros deve ser maior que zero.');
        return;
      }
      if (totalNum <= 0) {
        Alert.alert('Erro', 'Valor total deve ser maior que zero.');
        return;
      }

      const kmNum = parseInt(kmAtual, 10);
      if (!Number.isFinite(kmNum) || kmNum <= 0) {
        Alert.alert('Erro', 'Quilometragem inválida. Informe um valor numérico maior que zero.');
        return;
      }

      if (kmNum < dados.kmAtual) {
        Alert.alert('Erro', 'A quilometragem não pode ser menor que a última quilometragem registrada.');
        return;
      }

      const precoCalculado = totalNum / litrosNum;

      await insertFuelLog(
        new Date().toISOString(),
        kmNum,
        litrosNum,
        totalNum,
        precoCalculado,
        tanqueCheio
      );
      logger.info({ context: 'Abastecer.handleSalvar', message: 'Abastecimento salvo com sucesso.' });

      await atualizarDados();

      Alert.alert("Sucesso", `Abastecimento registrado!\nPreço: R$ ${precoCalculado.toFixed(3)}/L`, [
        { text: "OK", onPress: () => router.back() }
      ]);

    } catch (error) {
      logger.error({ context: 'Abastecer.handleSalvar', message: 'Falha ao salvar abastecimento.', error });
      Alert.alert("Erro", "Falha ao salvar.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
      <View style={styles.header}>
        <Text style={styles.title}>Novo Abastecimento</Text>
        <Text style={styles.subtitle}>Registre para controlar seu custo por Km</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Hodômetro (Km)</Text>
        <TextInput
          style={styles.input}
          value={kmAtual}
          onChangeText={setKmAtual}
          keyboardType="numeric"
          placeholderTextColor={colors.muted}
        />

        <View style={styles.row}>
          <View style={[styles.inputHalf, { marginRight: 10 }]}>
            <Text style={styles.label}>Valor Total (R$)</Text>
            <TextInput
              style={styles.input}
              value={valorTotal}
              onChangeText={setValorTotal}
              keyboardType="numeric"
              placeholder="Ex: 200.00"
              placeholderTextColor={colors.muted}
            />
          </View>
          <View style={styles.inputHalf}>
            <Text style={styles.label}>Litros</Text>
            <TextInput
              style={styles.input}
              value={litros}
              onChangeText={setLitros}
              keyboardType="numeric"
              placeholder="Ex: 35.5"
              placeholderTextColor={colors.muted}
            />
          </View>
        </View>

        <View style={styles.infoBox}>
          <Text style={styles.infoLabel}>Preço por Litro Calculado:</Text>
          <Text style={styles.infoValue}>R$ {getPrecoPorLitro()}</Text>
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Encheu o Tanque?</Text>
          <Switch
            value={tanqueCheio}
            onValueChange={setTanqueCheio}
            trackColor={{ false: colors.switchTrack, true: colors.primary }}
            thumbColor={tanqueCheio ? colors.text : colors.switchThumbOff}
          />
        </View>
        <Text style={styles.hint}>
          {tanqueCheio
            ? "✅ Isso permite calcular a média de consumo exata."
            : "⚠️ Abastecimento parcial não atualiza a média de consumo."}
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.button, salvando && { opacity: 0.7 }]}
        onPress={handleSalvar}
        disabled={salvando}
      >
        <Text style={styles.buttonText}>
          {salvando ? "SALVANDO..." : "CONFIRMAR ABASTECIMENTO"}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()}>
        <Text style={styles.cancelText}>Cancelar</Text>
      </TouchableOpacity>
    </ScrollView>
  );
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