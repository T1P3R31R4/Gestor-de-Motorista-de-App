import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface Despesa {
  id: number;
  category: string;
  description: string;
  amount: number;
  date: string;
  is_personal: boolean;
}

const CATEGORIAS = ['Manutenção', 'Aluguel', 'Alimentação', 'Seguro/Impostos', 'Limpeza', 'Outros'];

export default function DespesasScreen() {
  const { atualizarDados } = useData();
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoriaSelecionada, setCategoriaSelecionada] = useState(CATEGORIAS[0]);
  const [historico, setHistorico] = useState<Despesa[]>([]);
  const [loading, setLoading] = useState(false);

  // Estado para saber se é pessoal ou empresa
  const [isPersonal, setIsPersonal] = useState(false);

  // --- NOVO: FILTRO DE DATA 📅 ---
  const [dataFiltro, setDataFiltro] = useState(new Date());

  const getMesSQL = (date: Date) => {
    return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
  };

  const getMesFormatado = (date: Date) => {
    return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  };

  const mudarMes = (direcao: number) => {
    const novaData = new Date(dataFiltro);
    novaData.setMonth(novaData.getMonth() + direcao);
    setDataFiltro(novaData);
  };

  const carregarDespesas = async () => {
    try {
      const db = await SQLite.openDatabaseAsync('uberlucrativo.db');
      const mesAlvo = getMesSQL(dataFiltro);

      // Agora filtramos por mês!
      const result = await db.getAllAsync<any>(
        'SELECT * FROM expenses WHERE strftime("%Y-%m", date) = ? ORDER BY date DESC',
        [mesAlvo]
      );

      setHistorico(result.map(r => ({ ...r, is_personal: r.is_personal === 1 })));
    } catch (error) {
      console.error(error);
    }
  };

  // Recarrega sempre que mudar a data
  useFocusEffect(
    useCallback(() => {
      carregarDespesas();
    }, [dataFiltro])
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
        'INSERT INTO expenses (category, description, amount, date, is_personal) VALUES (?, ?, ?, ?, ?)',
        [categoriaSelecionada, descricao, valorNum, new Date().toISOString(), isPersonal ? 1 : 0]
      );

      setValor('');
      setDescricao('');
      setIsPersonal(false);

      // Se estivermos vendo o mês atual, recarrega a lista para mostrar o novo item
      const mesAtual = getMesSQL(new Date());
      const mesFiltro = getMesSQL(dataFiltro);

      if (mesAtual === mesFiltro) {
        await carregarDespesas();
      } else {
        // Se estiver vendo mês passado e adicionar algo hoje, avisa que salvou
        Alert.alert("Salvo!", "Despesa registrada no mês atual.");
      }

      await atualizarDados();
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
          await carregarDespesas();
          await atualizarDados();
        }
      }
    ]);
  };

  const renderItem = ({ item }: { item: Despesa }) => {
    const iconColor = item.is_personal ? '#FFA502' : '#FF4757';
    let iconName: any = 'wallet';

    if (item.category === 'Manutenção') iconName = 'build';
    else if (item.category === 'Alimentação') iconName = 'fast-food';
    else if (item.category === 'Aluguel') iconName = 'car';

    return (
      <View style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: iconColor + '20' }]}>
          <Ionicons name={iconName} size={24} color={iconColor} />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.cardTitle}>{item.category}</Text>
            {item.is_personal && (
              <View style={styles.badgePessoal}>
                <Text style={styles.badgePessoalText}>Pessoal</Text>
              </View>
            )}
          </View>
          <Text style={styles.cardDesc}>{item.description || 'Sem descrição'}</Text>
          <Text style={styles.cardDate}>{new Date(item.date).toLocaleDateString()}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.cardValue, { color: iconColor }]}>- R$ {item.amount.toFixed(2)}</Text>
          <TouchableOpacity onPress={() => deletarItem(item.id)}>
            <Ionicons name="trash-outline" size={18} color="#FF4757" style={{ marginTop: 5 }} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>

      {/* ScrollView envolve o topo para telas pequenas */}
      <View style={{ flex: 1 }}>
        <View style={styles.header}>
          <Text style={styles.title}>Despesas</Text>
          <Text style={styles.subtitle}>Registre manutenções e custos extras</Text>
        </View>

        {/* FORMULÁRIO (FIXO NO TOPO) */}
        <View style={styles.form}>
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
            <View style={{ flex: 1, marginRight: 10 }}>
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
            <View style={{ flex: 2 }}>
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

          <View style={styles.switchContainer}>
            <View>
              <Text style={styles.switchLabel}>É uma despesa pessoal?</Text>
              <Text style={styles.switchSubLabel}>
                {isPersonal ? "Sim (Desconta do seu bolso)" : "Não (Desconta do lucro do carro)"}
              </Text>
            </View>
            <Switch
              trackColor={{ false: "#333", true: "#FFA502" }}
              thumbColor={isPersonal ? "#fff" : "#f4f3f4"}
              onValueChange={() => setIsPersonal(prev => !prev)}
              value={isPersonal}
            />
          </View>

          <TouchableOpacity style={styles.button} onPress={handleSalvar} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? "SALVANDO..." : "ADICIONAR DESPESA"}</Text>
          </TouchableOpacity>
        </View>

        {/* TÍTULO + FILTRO DE MÊS */}
        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>Histórico</Text>

          <View style={styles.monthSelector}>
            <TouchableOpacity onPress={() => mudarMes(-1)} style={styles.navButton}>
              <Ionicons name="chevron-back" size={20} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.monthLabel}>{getMesFormatado(dataFiltro)}</Text>
            <TouchableOpacity onPress={() => mudarMes(1)} style={styles.navButton}>
              <Ionicons name="chevron-forward" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* LISTA DE GASTOS */}
        <FlatList
          data={historico}
          keyExtractor={item => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={<Text style={styles.emptyText}>Nenhuma despesa em {getMesFormatado(dataFiltro)}.</Text>}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', padding: 20 },
  header: { marginTop: 10, marginBottom: 15 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 14, color: '#aaa' },

  form: { marginBottom: 10 },
  catScroll: { marginBottom: 15, flexDirection: 'row' },
  catBadge: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, backgroundColor: '#333', marginRight: 10, borderWidth: 1, borderColor: '#444' },
  catBadgeActive: { backgroundColor: '#FF4757', borderColor: '#FF4757' },
  catText: { color: '#aaa', fontWeight: 'bold' },
  catTextActive: { color: '#fff' },

  row: { flexDirection: 'row', marginBottom: 15 },
  label: { color: '#aaa', marginBottom: 5, fontSize: 12 },
  input: { backgroundColor: '#1E1E1E', color: '#fff', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#333', fontSize: 16 },

  switchContainer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1E1E1E', padding: 15, borderRadius: 8, marginBottom: 15, borderWidth: 1, borderColor: '#333' },
  switchLabel: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  switchSubLabel: { color: '#aaa', fontSize: 12 },

  button: { backgroundColor: '#FF4757', padding: 15, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: 'bold' },

  // History Header com Filtro
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 10 },
  sectionTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },

  monthSelector: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#333', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4 },
  monthLabel: { color: '#fff', marginHorizontal: 8, fontWeight: 'bold', fontSize: 12, textTransform: 'capitalize' },
  navButton: { padding: 4 },

  card: { backgroundColor: '#1E1E1E', padding: 15, borderRadius: 10, marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  cardDesc: { color: '#aaa', fontSize: 12 },
  cardDate: { color: '#666', fontSize: 10, marginTop: 2 },
  cardValue: { fontWeight: 'bold', fontSize: 16 },

  badgePessoal: { backgroundColor: '#FFA502', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: 8 },
  badgePessoalText: { color: '#000', fontSize: 10, fontWeight: 'bold' },

  emptyText: { color: '#666', textAlign: 'center', marginTop: 20, fontStyle: 'italic' }
});