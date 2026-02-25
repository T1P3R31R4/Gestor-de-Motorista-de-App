import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

// Agora o ganho tem quantidade de viagens também
interface Ganho {
  id: string;
  plataforma: string;
  valor: string;
  quantidade: string; // Novo campo
}

const PLATAFORMAS = ['Uber', '99', 'Indriver', 'Particular', 'Outros'];

export default function FecharDiaScreen() {
  const router = useRouter();
  const { turnoAbertoId, atualizarDados } = useData();

  const [kmInicial, setKmInicial] = useState<number>(0);
  const [kmFinal, setKmFinal] = useState('');
  const [ganhos, setGanhos] = useState<Ganho[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);

  useEffect(() => {
    async function carregarDadosTurno() {
      if (!turnoAbertoId) return;
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      const resultado = await db.getAllAsync<{ start_km: number }>('SELECT start_km FROM shifts WHERE id = ?', [turnoAbertoId]);
      if (resultado && resultado.length > 0) setKmInicial(resultado[0].start_km);
    }
    carregarDadosTurno();
  }, [turnoAbertoId]);

  const adicionarGanho = (plataforma: string) => {
    setGanhos([...ganhos, { id: Date.now().toString(), plataforma, valor: '', quantidade: '' }]);
    setModalVisible(false);
  };

  const atualizarGanho = (id: string, campo: 'valor' | 'quantidade', texto: string) => {
    const novosGanhos = ganhos.map(g => g.id === id ? { ...g, [campo]: texto } : g);
    setGanhos(novosGanhos);
  };

  const removerGanho = (id: string) => {
    setGanhos(ganhos.filter(g => g.id !== id));
  };

  const totalFaturado = ganhos.reduce((acc, curr) => acc + (parseFloat(curr.valor.replace(',', '.')) || 0), 0);
  const totalViagens = ganhos.reduce((acc, curr) => acc + (parseInt(curr.quantidade) || 0), 0);

  const getRodagem = () => {
    const final = parseInt(kmFinal);
    if (!final || final <= kmInicial) return 0;
    return final - kmInicial;
  };

  const handleFinalizar = async () => {
    if (!kmFinal) return Alert.alert("Erro", "Informe a quilometragem final.");
    if (parseInt(kmFinal) < kmInicial) return Alert.alert("Erro", "Km final menor que inicial.");

    // Validação extra: Se preencheu valor, tem que preencher quantidade
    const temErro = ganhos.some(g => (g.valor && !g.quantidade) || (!g.valor && g.quantidade));
    if (temErro) return Alert.alert("Atenção", "Preencha o valor E a quantidade de viagens para cada app.");

    if (ganhos.length === 0) {
      Alert.alert("Confirmação", "Nenhum ganho lançado. Dia zerado?", [
        { text: "Cancelar", style: "cancel" },
        { text: "Confirmar", onPress: salvarNoBanco }
      ]);
      return;
    }
    salvarNoBanco();
  };

  const salvarNoBanco = async () => {
    setSalvando(true);
    try {
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      const dataHoraFim = new Date().toISOString();

      await db.runAsync(
        'UPDATE shifts SET end_time = ?, end_km = ? WHERE id = ?',
        [dataHoraFim, parseInt(kmFinal), turnoAbertoId]
      );

      for (const ganho of ganhos) {
        const valorFormatado = parseFloat(ganho.valor.replace(',', '.'));
        const qtdFormatada = parseInt(ganho.quantidade) || 1; // Se não informar, assume 1

        if (valorFormatado > 0) {
          // Agora salvamos também o ride_count
          await db.runAsync(
            'INSERT INTO rides (shift_id, platform, amount, ride_count, timestamp) VALUES (?, ?, ?, ?, ?)',
            [turnoAbertoId, ganho.plataforma, valorFormatado, qtdFormatada, dataHoraFim]
          );
        }
      }

      await atualizarDados();
      Alert.alert("Sucesso! 🏆",
        `Faturamento: R$ ${totalFaturado.toFixed(2)}\nViagens: ${totalViagens}\nRodagem: ${getRodagem()} Km`,
        [{ text: "OK", onPress: () => router.back() }]
      );

    } catch (error) {
      console.error("Erro ao fechar:", error);
      Alert.alert("Erro", "Falha ao salvar dados.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          <Text style={styles.title}>Fechar Caixa</Text>
          <Text style={styles.subtitle}>Insira os ganhos e corridas por App</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>🚗 Rodagem</Text>
          <View style={styles.rowInput}>
            <View style={{ flex: 1 }}>
              <Text style={styles.labelSmall}>Início</Text>
              <Text style={styles.staticValue}>{kmInicial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.labelSmall}>Final</Text>
              <TextInput
                style={styles.inputKm}
                value={kmFinal}
                onChangeText={setKmFinal}
                keyboardType="numeric"
                placeholder="00000"
                placeholderTextColor="#555"
              />
            </View>
          </View>
          <Text style={styles.resultText}>Total: {getRodagem()} Km</Text>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { marginTop: 10 }]}>💰 Entradas por App</Text>

          {ganhos.map((ganho) => (
            <View key={ganho.id} style={styles.ganhoItem}>
              {/* Nome do App */}
              <View style={styles.rowHeaderApp}>
                <View style={styles.ganhoIcon}>
                  <Text style={styles.ganhoIconText}>{ganho.plataforma[0]}</Text>
                </View>
                <Text style={styles.ganhoLabel}>{ganho.plataforma}</Text>
                <TouchableOpacity onPress={() => removerGanho(ganho.id)}>
                  <Ionicons name="trash-outline" size={20} color="#FF4757" />
                </TouchableOpacity>
              </View>

              {/* Inputs lado a lado */}
              <View style={styles.rowInputsApp}>
                {/* Input Valor */}
                <View style={styles.inputWrapper}>
                  <Text style={styles.inputLabel}>Valor (R$)</Text>
                  <TextInput
                    style={styles.inputValor}
                    value={ganho.valor}
                    onChangeText={(t) => atualizarGanho(ganho.id, 'valor', t)}
                    keyboardType="numeric"
                    placeholder="0,00"
                    placeholderTextColor="#555"
                  />
                </View>

                {/* Input Quantidade */}
                <View style={styles.inputWrapper}>
                  <Text style={styles.inputLabel}>Qtd. Viagens</Text>
                  <TextInput
                    style={styles.inputQtd}
                    value={ganho.quantidade}
                    onChangeText={(t) => atualizarGanho(ganho.id, 'quantidade', t)}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor="#555"
                  />
                </View>
              </View>
            </View>
          ))}

          <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
            <Ionicons name="add-circle-outline" size={24} color="#4CD137" />
            <Text style={styles.addButtonText}>Adicionar Receita</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.totalBox}>
          <View style={styles.rowTotal}>
            <Text style={styles.totalLabel}>Total: </Text>
            <Text style={styles.totalValue}>R$ {totalFaturado.toFixed(2)}</Text>
          </View>
          <Text style={styles.subTotalLabel}>{totalViagens} corridas realizadas</Text>
        </View>

        <TouchableOpacity
          style={[styles.finishButton, salvando && { opacity: 0.7 }]}
          onPress={handleFinalizar}
          disabled={salvando}
        >
          <Text style={styles.finishButtonText}>{salvando ? "FECHANDO..." : "ENCERRAR DIA"}</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>

      <Modal animationType="slide" transparent={true} visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Escolha a Plataforma</Text>
            {PLATAFORMAS.map(p => (
              <TouchableOpacity key={p} style={styles.modalItem} onPress={() => adicionarGanho(p)}>
                <Text style={styles.modalItemText}>{p}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.modalCancel} onPress={() => setModalVisible(false)}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 20, marginBottom: 20 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 14, color: '#aaa' },
  sectionTitle: { color: '#4CD137', fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  card: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 15, marginBottom: 20 },
  rowInput: { flexDirection: 'row', gap: 15 },
  labelSmall: { color: '#aaa', fontSize: 12, marginBottom: 5 },
  staticValue: { color: '#fff', fontSize: 22, fontWeight: 'bold', paddingTop: 10 },
  inputKm: { backgroundColor: '#333', color: '#fff', borderRadius: 8, padding: 10, fontSize: 20, fontWeight: 'bold', borderWidth: 1, borderColor: '#444' },
  resultText: { color: '#aaa', fontSize: 14, marginTop: 10, textAlign: 'right' },

  // Estilo Novo do Item de Ganho
  ganhoItem: { backgroundColor: '#1E1E1E', padding: 15, borderRadius: 10, marginBottom: 12, borderWidth: 1, borderColor: '#333' },
  rowHeaderApp: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, justifyContent: 'space-between' },
  ganhoIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#333', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  ganhoIconText: { color: '#fff', fontWeight: 'bold' },
  ganhoLabel: { color: '#fff', fontSize: 18, fontWeight: '600', flex: 1 },

  rowInputsApp: { flexDirection: 'row', gap: 15 },
  inputWrapper: { flex: 1 },
  inputLabel: { color: '#888', fontSize: 12, marginBottom: 4 },
  inputValor: { backgroundColor: '#2C2C2C', color: '#4CD137', borderRadius: 8, padding: 10, fontSize: 18, fontWeight: 'bold', borderWidth: 1, borderColor: '#444', textAlign: 'center' },
  inputQtd: { backgroundColor: '#2C2C2C', color: '#fff', borderRadius: 8, padding: 10, fontSize: 18, fontWeight: 'bold', borderWidth: 1, borderColor: '#444', textAlign: 'center' },

  addButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 15, borderWidth: 1, borderColor: '#333', borderRadius: 12, borderStyle: 'dashed', marginTop: 5 },
  addButtonText: { color: '#4CD137', marginLeft: 10, fontSize: 16 },

  totalBox: { marginTop: 30, alignItems: 'center', padding: 20, backgroundColor: '#1E1E1E', borderRadius: 15, borderWidth: 1, borderColor: '#4CD137' },
  rowTotal: { flexDirection: 'row', alignItems: 'baseline' },
  totalLabel: { color: '#aaa', fontSize: 16 },
  totalValue: { color: '#4CD137', fontSize: 32, fontWeight: 'bold' },
  subTotalLabel: { color: '#fff', marginTop: 5, fontSize: 14 },

  finishButton: { backgroundColor: '#FF4757', padding: 18, borderRadius: 12, alignItems: 'center', marginTop: 20 },
  finishButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#1E1E1E', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  modalTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  modalItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: '#333' },
  modalItemText: { color: '#fff', fontSize: 18 },
  modalCancel: { padding: 20, alignItems: 'center', marginTop: 10 },
  modalCancelText: { color: '#FF4757', fontSize: 18 }
});