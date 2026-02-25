import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { useRouter } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function AbastecerScreen() {
  const router = useRouter();
  const { atualizarDados, dados } = useData();

  const [kmAtual, setKmAtual] = useState(dados.kmAtual.toString());
  const [litros, setLitros] = useState('');
  const [valorTotal, setValorTotal] = useState('');
  const [tanqueCheio, setTanqueCheio] = useState(true);
  const [salvando, setSalvando] = useState(false);

  // Calcula preço por litro em tempo real para mostrar ao usuário
  const getPrecoPorLitro = () => {
    const l = parseFloat(litros.replace(',', '.'));
    const v = parseFloat(valorTotal.replace(',', '.'));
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
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

      const litrosNum = parseFloat(litros.replace(',', '.'));
      const totalNum = parseFloat(valorTotal.replace(',', '.'));
      const precoCalculado = totalNum / litrosNum;
      const kmNum = parseInt(kmAtual);

      await db.runAsync(
        `INSERT INTO fuel_logs (date, current_km, liters, total_paid, price_per_liter, is_full_tank) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [new Date().toISOString(), kmNum, litrosNum, totalNum, precoCalculado, tanqueCheio ? 1 : 0]
      );

      console.log("⛽ Abastecimento salvo!");

      // Atualiza o Dashboard (Preço médio da gasolina vai mudar lá)
      await atualizarDados();

      Alert.alert("Sucesso", `Abastecimento registrado!\nPreço: R$ ${precoCalculado.toFixed(3)}/L`, [
        { text: "OK", onPress: () => router.back() }
      ]);

    } catch (error) {
      console.error("Erro ao abastecer:", error);
      Alert.alert("Erro", "Falha ao salvar.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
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
          placeholderTextColor="#666"
        />

        <View style={styles.row}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={styles.label}>Valor Total (R$)</Text>
            <TextInput
              style={styles.input}
              value={valorTotal}
              onChangeText={setValorTotal}
              keyboardType="numeric"
              placeholder="Ex: 200.00"
              placeholderTextColor="#666"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Litros</Text>
            <TextInput
              style={styles.input}
              value={litros}
              onChangeText={setLitros}
              keyboardType="numeric"
              placeholder="Ex: 35.5"
              placeholderTextColor="#666"
            />
          </View>
        </View>

        {/* Exibição do Preço Calculado */}
        <View style={styles.infoBox}>
          <Text style={styles.infoLabel}>Preço por Litro Calculado:</Text>
          <Text style={styles.infoValue}>R$ {getPrecoPorLitro()}</Text>
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Encheu o Tanque?</Text>
          <Switch
            value={tanqueCheio}
            onValueChange={setTanqueCheio}
            trackColor={{ false: "#767577", true: "#4CD137" }}
            thumbColor={tanqueCheio ? "#fff" : "#f4f3f4"}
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
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 20, marginBottom: 30 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 16, color: '#aaa', marginTop: 5 },
  card: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 20, marginBottom: 30 },
  label: { color: '#fff', marginBottom: 8, fontSize: 14, fontWeight: '600' },
  input: { backgroundColor: '#333', color: '#fff', borderRadius: 8, padding: 15, marginBottom: 20, fontSize: 18, borderWidth: 1, borderColor: '#444' },
  row: { flexDirection: 'row' },
  infoBox: { backgroundColor: '#252525', padding: 15, borderRadius: 8, marginBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoLabel: { color: '#aaa' },
  infoValue: { color: '#4CD137', fontWeight: 'bold', fontSize: 18 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  switchLabel: { color: '#fff', fontSize: 18 },
  hint: { color: '#aaa', fontSize: 12, fontStyle: 'italic' },
  button: { backgroundColor: colors.warning, padding: 18, borderRadius: 12, alignItems: 'center', marginBottom: 15 },
  buttonText: { color: '#000', fontSize: 18, fontWeight: 'bold' },
  cancelButton: { alignItems: 'center', padding: 10 },
  cancelText: { color: '#aaa', fontSize: 16 }
});