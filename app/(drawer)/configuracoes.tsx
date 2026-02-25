import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function ConfiguracoesScreen() {
  const { dados, salvarConfiguracoes, resetarBancoDeDados } = useData();
  const router = useRouter();
  const [meta, setMeta] = useState('');
  const [consumo, setConsumo] = useState('');

  useEffect(() => {
    if (dados) {
      setMeta(dados.metaMensal.toString());
      setConsumo(dados.consumoEstimado.toString());
    }
  }, [dados]);

  const handleSalvar = async () => {
    const metaNum = parseFloat(meta.replace(',', '.'));
    const consumoNum = parseFloat(consumo.replace(',', '.'));

    if (isNaN(metaNum) || isNaN(consumoNum)) {
      Alert.alert("Erro", "Digite valores válidos.");
      return;
    }

    await salvarConfiguracoes(metaNum, consumoNum);
    
    // 👇 A MÁGICA ACONTECE AQUI
    Alert.alert("Sucesso", "Configurações salvas! 💾", [
      { 
        text: "OK", 
        onPress: () => router.back() // Volta para a tela anterior (Dashboard)
      }
    ]);
  };

  const handleReset = () => {
    Alert.alert(
      "Zona de Perigo ⚠️",
      "Tem certeza que deseja apagar TODOS os dados de corridas e abastecimentos? Essa ação não pode ser desfeita.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Sim, APAGAR TUDO", style: "destructive", onPress: resetarBancoDeDados }
      ]
    );
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Minha Garagem</Text>
        <Text style={styles.subtitle}>Ajustes finos do seu negócio</Text>
      </View>

      {/* Card de Metas */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="trophy-outline" size={24} color="#F1C40F" />
          <Text style={styles.cardTitle}>Meta Mensal (R$)</Text>
        </View>
        <Text style={styles.cardDesc}>Quanto você quer faturar por mês?</Text>
        <TextInput
          style={styles.input}
          value={meta}
          onChangeText={setMeta}
          keyboardType="numeric"
          placeholder="Ex: 3000"
          placeholderTextColor="#666"
        />
      </View>

      {/* Card de Consumo */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="speedometer-outline" size={24} color="#3498DB" />
          <Text style={styles.cardTitle}>Consumo Estimado (Km/L)</Text>
        </View>
        <Text style={styles.cardDesc}>
          Usado para calcular custos enquanto não temos dados reais de abastecimento suficientes.
        </Text>
        <TextInput
          style={styles.input}
          value={consumo}
          onChangeText={setConsumo}
          keyboardType="numeric"
          placeholder="Ex: 10.5"
          placeholderTextColor="#666"
        />
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            ℹ️ Atualmente, o sistema está usando:
            <Text style={{ fontWeight: 'bold', color: '#fff' }}> {dados.consumoMedio > 0 ? `Real (${dados.consumoMedio} Km/L)` : `Estimado (${dados.consumoEstimado} Km/L)`}</Text>
          </Text>
        </View>
      </View>

      <TouchableOpacity style={styles.saveButton} onPress={handleSalvar}>
        <Text style={styles.saveButtonText}>SALVAR ALTERAÇÕES</Text>
      </TouchableOpacity>

      <View style={styles.divider} />

      {/* Zona de Perigo */}
      <TouchableOpacity style={styles.dangerButton} onPress={handleReset}>
        <Ionicons name="trash-bin-outline" size={20} color="#FF4757" style={{ marginRight: 10 }} />
        <Text style={styles.dangerText}>Limpar Todos os Dados</Text>
      </TouchableOpacity>
      <Text style={styles.dangerDesc}>Apaga histórico de corridas e abastecimentos.</Text>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 20, marginBottom: 30 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 16, color: '#aaa' },

  card: { backgroundColor: '#1E1E1E', borderRadius: 12, padding: 20, marginBottom: 20 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  cardTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginLeft: 10 },
  cardDesc: { color: '#aaa', fontSize: 14, marginBottom: 15 },

  input: { backgroundColor: '#333', color: '#fff', borderRadius: 8, padding: 15, fontSize: 18, fontWeight: 'bold', borderWidth: 1, borderColor: '#444' },

  infoBox: { marginTop: 15, backgroundColor: 'rgba(52, 152, 219, 0.1)', padding: 10, borderRadius: 8 },
  infoText: { color: '#3498DB', fontSize: 12 },

  saveButton: { backgroundColor: colors.primary, padding: 18, borderRadius: 12, alignItems: 'center', marginBottom: 30 },
  saveButtonText: { color: '#000', fontSize: 16, fontWeight: 'bold' },

  divider: { height: 1, backgroundColor: '#333', marginBottom: 30 },

  dangerButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 15, borderWidth: 1, borderColor: '#FF4757', borderRadius: 12, borderStyle: 'dashed' },
  dangerText: { color: '#FF4757', fontSize: 16, fontWeight: 'bold' },
  dangerDesc: { color: '#666', fontSize: 12, textAlign: 'center', marginTop: 10, marginBottom: 50 },
});