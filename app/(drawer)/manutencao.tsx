import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface Lembrete {
  id: number;
  title: string;
  last_km: number;
  interval_km: number;
}

export default function ManutencaoScreen() {
  const { dados, atualizarDados } = useData();
  const [lembretes, setLembretes] = useState<Lembrete[]>([]);
  const [loading, setLoading] = useState(false);

  // Estados para o Modal de "Realizar Manutenção"
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Lembrete | null>(null);
  const [custo, setCusto] = useState('');
  const [kmRealizado, setKmRealizado] = useState('');

  const carregarLembretes = async () => {
    const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
    const result = await db.getAllAsync<Lembrete>('SELECT * FROM maintenance_reminders');
    setLembretes(result);
  };

  useFocusEffect(
    useCallback(() => {
      carregarLembretes();
      if (dados.kmAtual) setKmRealizado(dados.kmAtual.toString());
    }, [dados.kmAtual])
  );

  const abrirModal = (item: Lembrete) => {
    setSelectedItem(item);
    setCusto('');
    setKmRealizado(dados.kmAtual.toString()); // Já sugere o km atual
    setModalVisible(true);
  };

  const confirmarManutencao = async () => {
    if (!selectedItem || !custo || !kmRealizado) {
      Alert.alert("Erro", "Preencha o valor e a quilometragem.");
      return;
    }

    setLoading(true);
    try {
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      const kmNum = parseInt(kmRealizado);
      const custoNum = parseFloat(custo.replace(',', '.'));

      // 1. Atualiza o Lembrete (Reseta a contagem)
      await db.runAsync(
        'UPDATE maintenance_reminders SET last_km = ? WHERE id = ?',
        [kmNum, selectedItem.id]
      );

      // 2. Lança como Despesa no Financeiro (Automático!)
      await db.runAsync(
        'INSERT INTO expenses (category, description, amount, date) VALUES (?, ?, ?, ?)',
        ['Manutenção', `Manutenção: ${selectedItem.title}`, custoNum, new Date().toISOString()]
      );

      Alert.alert("Sucesso! 🔧", "Manutenção registrada e despesa lançada.");
      setModalVisible(false);
      await carregarLembretes();
      await atualizarDados(); // Atualiza o financeiro global

    } catch (error) {
      console.error(error);
      Alert.alert("Erro", "Falha ao registrar.");
    } finally {
      setLoading(false);
    }
  };

  const renderItem = ({ item }: { item: Lembrete }) => {
    // Lógica da Barra de Progresso
    const proximaTroca = item.last_km + item.interval_km;
    const faltaKm = proximaTroca - dados.kmAtual;
    const progresso = Math.min(100, Math.max(0, ((dados.kmAtual - item.last_km) / item.interval_km) * 100));

    // Cores baseadas na urgência
    let corBarra = '#4CD137'; // Verde
    let statusText = 'Em dia';

    if (faltaKm <= 0) {
      corBarra = '#FF4757'; // Vermelho (Vencido)
      statusText = `Venceu há ${Math.abs(faltaKm)} Km!`;
    } else if (faltaKm < 1000) {
      corBarra = colors.warning; // Amarelo (Perto)
      statusText = `Atenção: Faltam ${faltaKm} Km`;
    } else {
      statusText = `Faltam ${faltaKm} Km`;
    }

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{item.title}</Text>
          <TouchableOpacity style={styles.btnAction} onPress={() => abrirModal(item)}>
            <Text style={styles.btnActionText}>REALIZAR</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.progressBg}>
          <View style={[styles.progressFill, { width: `${progresso}%`, backgroundColor: corBarra }]} />
        </View>

        <View style={styles.cardFooter}>
          <Text style={[styles.statusText, { color: corBarra }]}>{statusText}</Text>
          <Text style={styles.metaText}>Próx: {proximaTroca} Km</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Manutenção Preventiva</Text>
        <Text style={styles.subtitle}>Gerencie a saúde do seu veículo</Text>
      </View>

      <View style={styles.infoBox}>
        <Ionicons name="speedometer-outline" size={24} color="#aaa" />
        <Text style={styles.infoText}>Km Atual do Veículo: <Text style={{ color: '#fff', fontWeight: 'bold' }}>{dados.kmAtual}</Text></Text>
      </View>

      <FlatList
        data={lembretes}
        keyExtractor={item => item.id.toString()}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 20 }}
        ListEmptyComponent={<Text style={styles.empty}>Nenhum lembrete configurado.</Text>}
      />

      {/* MODAL DE REALIZAÇÃO */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Registrar Manutenção</Text>
            <Text style={styles.modalSub}>{selectedItem?.title}</Text>

            <Text style={styles.label}>Quanto Custou? (R$)</Text>
            <TextInput
              style={styles.input}
              value={custo}
              onChangeText={setCusto}
              keyboardType="numeric"
              placeholder="0,00"
              placeholderTextColor="#555"
              autoFocus
            />

            <Text style={styles.label}>Km no momento da troca</Text>
            <TextInput
              style={styles.input}
              value={kmRealizado}
              onChangeText={setKmRealizado}
              keyboardType="numeric"
            />

            <TouchableOpacity style={styles.btnConfirm} onPress={confirmarManutencao} disabled={loading}>
              <Text style={styles.btnConfirmText}>{loading ? "SALVANDO..." : "CONFIRMAR & LANÇAR DESPESA"}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.btnCancel} onPress={() => setModalVisible(false)}>
              <Text style={styles.btnCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 10, marginBottom: 20 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 14, color: '#aaa' },

  infoBox: { flexDirection: 'row', backgroundColor: '#1E1E1E', padding: 15, borderRadius: 10, alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#333' },
  infoText: { color: '#aaa', marginLeft: 10, fontSize: 16 },

  card: { backgroundColor: '#1E1E1E', padding: 20, borderRadius: 12, marginBottom: 15 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  cardTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  btnAction: { backgroundColor: '#333', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: '#555' },
  btnActionText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  progressBg: { height: 8, backgroundColor: '#333', borderRadius: 4, marginBottom: 10 },
  progressFill: { height: 8, borderRadius: 4 },

  cardFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  statusText: { fontWeight: 'bold', fontSize: 14 },
  metaText: { color: '#666', fontSize: 12 },

  empty: { color: '#666', textAlign: 'center', marginTop: 30 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: 20 },
  modalContent: { backgroundColor: '#1E1E1E', borderRadius: 16, padding: 25 },
  modalTitle: { color: '#fff', fontSize: 22, fontWeight: 'bold', textAlign: 'center' },
  modalSub: { color: '#4CD137', fontSize: 16, textAlign: 'center', marginBottom: 20, fontWeight: 'bold' },

  label: { color: '#aaa', marginBottom: 8, marginTop: 10 },
  input: { backgroundColor: '#333', color: '#fff', borderRadius: 8, padding: 15, fontSize: 18, fontWeight: 'bold' },

  btnConfirm: { backgroundColor: '#4CD137', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 30 },
  btnConfirmText: { color: '#000', fontWeight: 'bold', fontSize: 16 },
  btnCancel: { padding: 15, alignItems: 'center', marginTop: 10 },
  btnCancelText: { color: '#FF4757', fontSize: 16 }
});