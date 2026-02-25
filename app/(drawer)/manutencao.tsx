import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface Lembrete {
  id: number;
  title: string;
  last_km: number;
  interval_km: number;
  notes: string;
}

export default function ManutencaoScreen() {
  const { dados, atualizarDados } = useData();
  const [lembretes, setLembretes] = useState<Lembrete[]>([]);
  const [loading, setLoading] = useState(false);

  // Modal States
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Lembrete | null>(null);
  const [custo, setCusto] = useState('');
  const [kmRealizado, setKmRealizado] = useState('');
  const [intervaloNovo, setIntervaloNovo] = useState(''); // Quantos Km dura esse novo óleo/peça?
  const [detalhes, setDetalhes] = useState(''); // Qual a marca/modelo?

  const carregarLembretes = async () => {
    const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
    // Busca incluindo a coluna notes (se nao existir ainda, o banco inicialize cuida ou pode dar undefined, tratamos no render)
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
    setKmRealizado(dados.kmAtual.toString());
    setIntervaloNovo(item.interval_km.toString()); // Sugere manter o mesmo intervalo
    setDetalhes(item.notes || ''); // Traz a marca usada da última vez para lembrar o motorista
    setModalVisible(true);
  };

  const confirmarManutencao = async () => {
    if (!selectedItem || !custo || !kmRealizado || !intervaloNovo) {
      Alert.alert("Erro", "Preencha todos os campos obrigatórios.");
      return;
    }

    setLoading(true);
    try {
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      const kmNum = parseInt(kmRealizado);
      const custoNum = parseFloat(custo.replace(',', '.'));
      const intervaloNum = parseInt(intervaloNovo);

      // 1. Atualiza o Lembrete (Reseta Km, Atualiza Intervalo e Notas)
      await db.runAsync(
        'UPDATE maintenance_reminders SET last_km = ?, interval_km = ?, notes = ? WHERE id = ?',
        [kmNum, intervaloNum, detalhes, selectedItem.id]
      );

      // 2. Lança como Despesa no Financeiro (Sempre como "Carro/Empresa")
      await db.runAsync(
        'INSERT INTO expenses (category, description, amount, date, is_personal) VALUES (?, ?, ?, ?, ?)',
        ['Manutenção', `Manutenção: ${selectedItem.title} (${detalhes})`, custoNum, new Date().toISOString(), 0]
      );

      Alert.alert("Sucesso! 🔧", "Manutenção registrada!");
      setModalVisible(false);
      await carregarLembretes();
      await atualizarDados();

    } catch (error) {
      console.error(error);
      Alert.alert("Erro", "Falha ao registrar.");
    } finally {
      setLoading(false);
    }
  };

  const renderItem = ({ item }: { item: Lembrete }) => {
    const proximaTroca = item.last_km + item.interval_km;
    const faltaKm = proximaTroca - dados.kmAtual;
    const progresso = Math.min(100, Math.max(0, ((dados.kmAtual - item.last_km) / item.interval_km) * 100));

    let corBarra = '#4CD137'; // Verde
    let statusText = 'Em dia';

    if (faltaKm <= 0) {
      corBarra = '#FF4757'; // Vermelho
      statusText = `VENCIDO há ${Math.abs(faltaKm)} Km!`;
    } else if (faltaKm < 1000) {
      corBarra = colors.warning;
      statusText = `Atenção: Faltam ${faltaKm} Km`;
    } else {
      statusText = `Faltam ${faltaKm} Km`;
    }

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            {/* Mostra a marca/detalhe salvo para o motorista lembrar */}
            {item.notes ? <Text style={styles.cardDetail}>Usando: {item.notes}</Text> : null}
          </View>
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
        <Text style={styles.title}>Oficina Inteligente</Text>
        <Text style={styles.subtitle}>Controle preventivo do veículo</Text>
      </View>

      <View style={styles.infoBox}>
        <Ionicons name="speedometer-outline" size={24} color="#aaa" />
        <Text style={styles.infoText}>Km Atual: <Text style={{ color: '#fff', fontWeight: 'bold' }}>{dados.kmAtual}</Text></Text>
      </View>

      <FlatList
        data={lembretes}
        keyExtractor={item => item.id.toString()}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 20 }}
      />

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalContent}>
            <Text style={styles.modalTitle}>Registrar Manutenção</Text>
            <Text style={styles.modalSub}>{selectedItem?.title}</Text>

            <Text style={styles.label}>Valor Pago (R$)</Text>
            <TextInput style={styles.input} value={custo} onChangeText={setCusto} keyboardType="numeric" placeholder="0,00" placeholderTextColor="#555" autoFocus />

            <Text style={styles.label}>Km no momento da troca</Text>
            <TextInput style={styles.input} value={kmRealizado} onChangeText={setKmRealizado} keyboardType="numeric" />

            {/* NOVOS CAMPOS INTELIGENTES */}
            <Text style={styles.label}>Durabilidade (Km da peça/óleo novo)</Text>
            <Text style={styles.helperText}>Ex: Óleo sintético dura 10000, Mineral dura 5000</Text>
            <TextInput style={styles.input} value={intervaloNovo} onChangeText={setIntervaloNovo} keyboardType="numeric" />

            <Text style={styles.label}>Marca / Modelo / Obs</Text>
            <TextInput style={styles.input} value={detalhes} onChangeText={setDetalhes} placeholder="Ex: Óleo 5W30 Shell" placeholderTextColor="#555" />

            <TouchableOpacity style={styles.btnConfirm} onPress={confirmarManutencao} disabled={loading}>
              <Text style={styles.btnConfirmText}>{loading ? "SALVANDO..." : "CONFIRMAR TROCA"}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.btnCancel} onPress={() => setModalVisible(false)}>
              <Text style={styles.btnCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 10, marginBottom: 20 },
  title: { fontSize: 26, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 14, color: '#aaa' },

  infoBox: { flexDirection: 'row', backgroundColor: '#1E1E1E', padding: 15, borderRadius: 10, alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#333' },
  infoText: { color: '#aaa', marginLeft: 10, fontSize: 16 },

  card: { backgroundColor: '#1E1E1E', padding: 20, borderRadius: 12, marginBottom: 15 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 15 },
  cardTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  cardDetail: { color: '#4CD137', fontSize: 12, marginTop: 4, fontStyle: 'italic' },

  btnAction: { backgroundColor: '#333', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: '#555' },
  btnActionText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  progressBg: { height: 8, backgroundColor: '#333', borderRadius: 4, marginBottom: 10 },
  progressFill: { height: 8, borderRadius: 4 },

  cardFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  statusText: { fontWeight: 'bold', fontSize: 14 },
  metaText: { color: '#666', fontSize: 12 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: 20 },
  modalContent: { backgroundColor: '#1E1E1E', borderRadius: 16, padding: 25 },
  modalTitle: { color: '#fff', fontSize: 22, fontWeight: 'bold', textAlign: 'center' },
  modalSub: { color: '#4CD137', fontSize: 16, textAlign: 'center', marginBottom: 20, fontWeight: 'bold' },

  label: { color: '#aaa', marginBottom: 5, marginTop: 15, fontWeight: 'bold' },
  helperText: { color: '#666', fontSize: 11, marginBottom: 5 },
  input: { backgroundColor: '#333', color: '#fff', borderRadius: 8, padding: 12, fontSize: 16 },

  btnConfirm: { backgroundColor: '#4CD137', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 30 },
  btnConfirmText: { color: '#000', fontWeight: 'bold', fontSize: 16 },
  btnCancel: { padding: 15, alignItems: 'center', marginTop: 10 },
  btnCancelText: { color: '#FF4757', fontSize: 16 }
});