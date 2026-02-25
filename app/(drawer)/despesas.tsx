import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface Despesa {
  id: number;
  category: string;
  description: string;
  amount: number;
  date: string;
}

const CATEGORIAS = ['Manutenção', 'Alimentação', 'Seguro/Impostos', 'Limpeza', 'Outros'];

export default function DespesasScreen() {
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoriaSelecionada, setCategoriaSelecionada] = useState(CATEGORIAS[0]);
  const [historico, setHistorico] = useState<Despesa[]>([]);
  const [loading, setLoading] = useState(false);

  const carregarDespesas = async () => {
    const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
    const result = await db.getAllAsync<Despesa>(
      'SELECT * FROM expenses ORDER BY date DESC'
    );
    setHistorico(result);
  };

  useFocusEffect(
    useCallback(() => {
      carregarDespesas();
    }, [])
  );

  const handleSalvar = async () => {
    if (!valor) {
      Alert.alert("Erro", "Digite o valor da despesa.");
      return;
    }

    setLoading(true);
    try {
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      const valorNum = parseFloat(valor.replace(',', '.'));
      
      await db.runAsync(
        'INSERT INTO expenses (category, description, amount, date) VALUES (?, ?, ?, ?)',
        [categoriaSelecionada, descricao, valorNum, new Date().toISOString()]
      );

      setValor('');
      setDescricao('');
      await carregarDespesas();
      Alert.alert("Sucesso", "Despesa registrada!");
    } catch (error) {
      console.error(error);
      Alert.alert("Erro", "Falha ao salvar despesa.");
    } finally {
      setLoading(false);
    }
  };

  const deletarItem = (id: number) => {
    Alert.alert("Excluir", "Tem certeza?", [
      { text: "Cancelar" },
      { 
        text: "Sim", 
        style: 'destructive',
        onPress: async () => {
          const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
          await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]);
          carregarDespesas();
        }
      }
    ]);
  };

  const renderItem = ({ item }: { item: Despesa }) => (
    <View style={styles.card}>
      <View style={styles.iconBox}>
        <Ionicons 
          name={item.category === 'Manutenção' ? 'build' : item.category === 'Alimentação' ? 'fast-food' : 'wallet'} 
          size={24} color="#fff" 
        />
      </View>
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={styles.cardTitle}>{item.category}</Text>
        <Text style={styles.cardDesc}>{item.description || 'Sem descrição'}</Text>
        <Text style={styles.cardDate}>{new Date(item.date).toLocaleDateString()}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.cardValue}>- R$ {item.amount.toFixed(2)}</Text>
        <TouchableOpacity onPress={() => deletarItem(item.id)}>
          <Ionicons name="trash-outline" size={18} color="#FF4757" style={{marginTop: 5}} />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Despesas</Text>
        <Text style={styles.subtitle}>Registre manutenções e custos extras</Text>
      </View>

      <View style={styles.form}>
        {/* Seletor de Categorias */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
          {CATEGORIAS.map(cat => (
            <TouchableOpacity 
              key={cat} 
              style={[styles.catBadge, categoriaSelecionada === cat && styles.catBadgeActive]}
              onPress={() => setCategoriaSelecionada(cat)}
            >
              <Text style={[styles.catText, categoriaSelecionada === cat && styles.catTextActive]}>{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.row}>
          <View style={{flex: 1, marginRight: 10}}>
            <Text style={styles.label}>Valor (R$)</Text>
            <TextInput
              style={styles.input}
              value={valor}
              onChangeText={setValor}
              keyboardType="numeric"
              placeholder="0,00"
              placeholderTextColor="#555"
            />
          </View>
          <View style={{flex: 2}}>
            <Text style={styles.label}>Descrição (Opcional)</Text>
            <TextInput
              style={styles.input}
              value={descricao}
              onChangeText={setDescricao}
              placeholder="Ex: Troca de óleo"
              placeholderTextColor="#555"
            />
          </View>
        </View>

        <TouchableOpacity style={styles.button} onPress={handleSalvar} disabled={loading}>
          <Text style={styles.buttonText}>{loading ? "SALVANDO..." : "ADICIONAR DESPESA"}</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Histórico de Gastos</Text>

      <FlatList
        data={historico}
        keyExtractor={item => item.id.toString()}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 20 }}
        ListEmptyComponent={<Text style={styles.emptyText}>Nenhuma despesa registrada.</Text>}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 10, marginBottom: 20 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 14, color: '#aaa' },
  
  form: { marginBottom: 20 },
  catScroll: { marginBottom: 15, flexDirection: 'row' },
  catBadge: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, backgroundColor: '#333', marginRight: 10, borderWidth: 1, borderColor: '#444' },
  catBadgeActive: { backgroundColor: '#FF4757', borderColor: '#FF4757' },
  catText: { color: '#aaa', fontWeight: 'bold' },
  catTextActive: { color: '#fff' },

  row: { flexDirection: 'row', marginBottom: 15 },
  label: { color: '#aaa', marginBottom: 5, fontSize: 12 },
  input: { backgroundColor: '#1E1E1E', color: '#fff', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#333', fontSize: 16 },
  
  button: { backgroundColor: '#FF4757', padding: 15, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: 'bold' },

  sectionTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 10, marginTop: 10 },
  
  card: { backgroundColor: '#1E1E1E', padding: 15, borderRadius: 10, marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#333', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  cardDesc: { color: '#aaa', fontSize: 12 },
  cardDate: { color: '#666', fontSize: 10, marginTop: 2 },
  cardValue: { color: '#FF4757', fontWeight: 'bold', fontSize: 16 },

  emptyText: { color: '#666', textAlign: 'center', marginTop: 20, fontStyle: 'italic' }
});