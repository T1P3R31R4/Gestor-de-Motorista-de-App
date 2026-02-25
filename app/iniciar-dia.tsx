import { colors } from '@/constants/AppColors'; // Caminho corrigido com @
import { useData } from '@/contexts/DataContext'; // Caminho corrigido com @
import { useRouter } from 'expo-router';
import * as SQLite from 'expo-sqlite'; // <--- Importamos o Banco
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function IniciarDiaScreen() {
  const router = useRouter();
  const { dados, atualizarDados } = useData();

  // Estado para o botão não ser clicado duas vezes
  const [salvando, setSalvando] = useState(false);

  const [kmInicial, setKmInicial] = useState(dados.kmAtual.toString());
  const [horario, setHorario] = useState(new Date().toLocaleTimeString().slice(0, 5));

  const handleIniciar = async () => {
    if (!kmInicial) {
      Alert.alert("Erro", "Por favor, confirme a quilometragem.");
      return;
    }

    setSalvando(true);

    try {
      // 1. Abre o banco de dados
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');

      // 2. Prepara a data atual completa (ISO) para salvar no banco
      // (O usuário vê só a hora, mas salvamos o timestamp completo para relatórios)
      const dataHoraAtual = new Date().toISOString();

      // 3. Executa a gravação (INSERT)
      const resultado = await db.runAsync(
        'INSERT INTO shifts (start_time, start_km) VALUES (?, ?)',
        [dataHoraAtual, parseInt(kmInicial)]
      );

      console.log("✅ Turno iniciado com sucesso! ID do Turno:", resultado.lastInsertRowId);

      // 4. Avisa o app globalmente que o turno começou
      await atualizarDados();

      // 5. Sucesso e Voltar
      Alert.alert("Sucesso", "Dia iniciado! Boa rodagem 🚗", [
        {
          text: "OK",
          onPress: () => router.back() // Volta para o Dashboard
        }
      ]);

    } catch (error) {
      console.error("Erro ao iniciar turno:", error);
      Alert.alert("Erro", "Falha ao salvar no banco de dados.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Iniciar Rodagem</Text>
        <Text style={styles.subtitle}>Confira os dados antes de sair</Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.label}>Hodômetro Inicial (Km)</Text>
        <TextInput
          style={styles.input}
          value={kmInicial}
          onChangeText={setKmInicial}
          keyboardType="numeric"
          placeholderTextColor="#666"
        />

        <Text style={styles.label}>Horário de Início</Text>
        <TextInput
          style={styles.input}
          value={horario}
          onChangeText={setHorario}
          placeholder="00:00"
          placeholderTextColor="#666"
          editable={false} // Bloqueado por enquanto para simplificar (usa hora do sistema)
        />

        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            💡 O último fechamento foi com {dados.kmAtual} Km.
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.button, salvando && { opacity: 0.7 }]}
        onPress={handleIniciar}
        disabled={salvando}
      >
        <Text style={styles.buttonText}>
          {salvando ? "SALVANDO..." : "CONFIRMAR SAÍDA"}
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
  formCard: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 20, marginBottom: 30 },
  label: { color: '#fff', marginBottom: 8, fontSize: 14, fontWeight: '600' },
  input: {
    backgroundColor: '#333',
    color: '#fff',
    borderRadius: 8,
    padding: 15,
    marginBottom: 20,
    fontSize: 18,
    borderWidth: 1,
    borderColor: '#444'
  },
  infoBox: { backgroundColor: 'rgba(76, 209, 55, 0.1)', padding: 10, borderRadius: 8 },
  infoText: { color: '#4CD137', fontSize: 12 },
  button: {
    backgroundColor: colors.primary, // Usando a cor do arquivo de constantes
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 15,
  },
  buttonText: { color: '#000', fontSize: 18, fontWeight: 'bold' },
  cancelButton: { alignItems: 'center', padding: 10 },
  cancelText: { color: '#aaa', fontSize: 16 }
});