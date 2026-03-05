import MonthSelector from '@/components/MonthSelector';
import TransactionCard from '@/components/TransactionCard';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
    deleteExpense,
    getExpensesByMonth,
    getFixedCosts,
    getMesSQL,
    insertExpense,
    upsertFixedCost,
} from '@/database/services';
import { logger } from '@/utils/logger';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

interface Despesa {
  id: number;
  category: string;
  description: string | null;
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
  const [isPersonal, setIsPersonal] = useState(false);
  const [dataFiltro, setDataFiltro] = useState(new Date());
  const [ipva, setIpva] = useState('');
  const [seguro, setSeguro] = useState('');
  const [financiamento, setFinanciamento] = useState('');

  const getMesFormatado = (date: Date) => {
    return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  };

  const mudarMes = (direcao: number) => {
    const novaData = new Date(dataFiltro);
    novaData.setMonth(novaData.getMonth() + direcao);
    setDataFiltro(novaData);
  };

  const carregarDespesas = useCallback(async () => {
    try {
      const mesAlvo = getMesSQL(dataFiltro);
      const result = await getExpensesByMonth(mesAlvo);
      setHistorico(result.map(r => ({ ...r, is_personal: r.is_personal === 1 })));

      const fixed = await getFixedCosts();
      setIpva((fixed.find((f) => f.name === 'IPVA')?.annual_amount ?? 0).toFixed(2));
      setSeguro((fixed.find((f) => f.name === 'Seguro')?.annual_amount ?? 0).toFixed(2));
      setFinanciamento((fixed.find((f) => f.name === 'Financiamento')?.annual_amount ?? 0).toFixed(2));
    } catch (error) {
      logger.error({ context: 'Despesas.carregarDespesas', message: 'Falha ao carregar despesas.', error });
    }
  }, [dataFiltro]);

  const salvarCustosFixos = async () => {
    try {
      await upsertFixedCost('IPVA', Math.max(parseMoney(ipva), 0));
      await upsertFixedCost('Seguro', Math.max(parseMoney(seguro), 0));
      await upsertFixedCost('Financiamento', Math.max(parseMoney(financiamento), 0));
      await atualizarDados();
      Alert.alert('Sucesso', 'Custos anuais atualizados.');
    } catch (error) {
      logger.error({ context: 'Despesas.salvarCustosFixos', message: 'Falha ao salvar custos fixos.', error });
      Alert.alert('Erro', 'Nao foi possivel salvar os custos fixos.');
    }
  };

  useFocusEffect(
    useCallback(() => {
      carregarDespesas();
    }, [carregarDespesas])
  );

  const handleSalvar = async () => {
    if (!valor) {
      Alert.alert("Erro", "Digite o valor da despesa.");
      return;
    }

    setLoading(true);
    try {
      const valorNum = parseMoney(valor);
      await insertExpense(
        categoriaSelecionada,
        descricao,
        valorNum,
        new Date().toISOString(),
        isPersonal
      );

      setValor('');
      setDescricao('');
      setIsPersonal(false);

      const mesAtual = getMesSQL(new Date());
      const mesFiltro = getMesSQL(dataFiltro);

      if (mesAtual === mesFiltro) {
        await carregarDespesas();
      } else {
        Alert.alert("Salvo!", "Despesa registrada no mês atual.");
      }

      await atualizarDados();
    } catch (error) {
      logger.error({ context: 'Despesas.handleSalvar', message: 'Falha ao salvar despesa.', error });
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
          await deleteExpense(id);
          await carregarDespesas();
          await atualizarDados();
        }
      }
    ]);
  };

  const getIconForCategory = (category: string): React.ComponentProps<typeof Ionicons>['name'] => {
    if (category === 'Manutenção') return 'build';
    if (category === 'Alimentação') return 'fast-food';
    if (category === 'Aluguel') return 'car';
    return 'wallet';
  };

  const renderItem = ({ item }: { item: Despesa }) => {
    const iconColor = item.is_personal ? colors.personal : colors.danger;

    return (
      <TransactionCard
        iconName={getIconForCategory(item.category)}
        iconColor={iconColor}
        description={item.category}
        details={item.description || 'Sem descrição'}
        date={new Date(item.date).toLocaleDateString()}
        amount={item.amount}
        amountColor={iconColor}
        sinal="-"
        onDelete={() => deletarItem(item.id)}
        showBadge={item.is_personal}
        badgeText="Pessoal"
      />
    );
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <View style={styles.inner}>
        <View style={styles.header}>
          <Text style={styles.title}>Despesas</Text>
          <Text style={styles.subtitle}>Registre manutenções e custos extras</Text>
        </View>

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
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Valor (R$)</Text>
              <TextInput
                style={styles.input}
                value={valor}
                onChangeText={setValor}
                keyboardType="numeric"
                placeholder="0,00"
                placeholderTextColor={colors.muted}
              />
            </View>
            <View style={styles.inputGroupWide}>
              <Text style={styles.label}>Descrição (Opcional)</Text>
              <TextInput
                style={styles.input}
                value={descricao}
                onChangeText={setDescricao}
                placeholder="Ex: Troca de óleo"
                placeholderTextColor={colors.muted}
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
              trackColor={{ false: colors.inputBackground, true: colors.personal }}
              thumbColor={isPersonal ? colors.text : colors.switchThumbOff}
              onValueChange={() => setIsPersonal(prev => !prev)}
              value={isPersonal}
            />
          </View>

          <TouchableOpacity style={styles.button} onPress={handleSalvar} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? "SALVANDO..." : "ADICIONAR DESPESA"}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>Histórico</Text>
          <MonthSelector
            formattedMonth={getMesFormatado(dataFiltro)}
            onPrev={() => mudarMes(-1)}
            onNext={() => mudarMes(1)}
            compact
          />
        </View>

        <FlatList
          data={historico}
          keyExtractor={item => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Nenhuma despesa em {getMesFormatado(dataFiltro)}.</Text>
          }
        />

        <View style={styles.fixedCostsCard}>
          <Text style={styles.sectionTitle}>Custos Anuais/Fixos</Text>
          <Text style={styles.fixedHelp}>Esses valores sao diluidos automaticamente para reserva diaria no Cofre.</Text>

          <Text style={styles.label}>IPVA anual (R$)</Text>
          <TextInput style={styles.input} value={ipva} onChangeText={setIpva} keyboardType="numeric" placeholder="0,00" placeholderTextColor={colors.muted} />

          <Text style={styles.label}>Seguro anual (R$)</Text>
          <TextInput style={styles.input} value={seguro} onChangeText={setSeguro} keyboardType="numeric" placeholder="0,00" placeholderTextColor={colors.muted} />

          <Text style={styles.label}>Financiamento anual (R$)</Text>
          <TextInput style={styles.input} value={financiamento} onChangeText={setFinanciamento} keyboardType="numeric" placeholder="0,00" placeholderTextColor={colors.muted} />

          <TouchableOpacity style={styles.buttonSecondary} onPress={salvarCustosFixos}>
            <Text style={styles.buttonText}>SALVAR CUSTOS FIXOS</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 20,
  },
  inner: {
    flex: 1,
  },
  header: {
    marginTop: 10,
    marginBottom: 15,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  form: {
    marginBottom: 10,
  },
  catScroll: {
    marginBottom: 15,
    flexDirection: 'row',
  },
  catBadge: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.inputBackground,
    marginRight: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catBadgeActive: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  catText: {
    color: colors.textSecondary,
    fontWeight: 'bold',
  },
  catTextActive: {
    color: colors.text,
  },
  row: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  inputGroup: {
    flex: 1,
    marginRight: 10,
  },
  inputGroupWide: {
    flex: 2,
  },
  label: {
    color: colors.textSecondary,
    marginBottom: 5,
    fontSize: 12,
  },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    fontSize: 16,
  },
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  switchLabel: {
    color: colors.text,
    fontWeight: 'bold',
    fontSize: 16,
  },
  switchSubLabel: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  button: {
    backgroundColor: colors.danger,
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: colors.text,
    fontWeight: 'bold',
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 10,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  listContent: {
    paddingBottom: 20,
  },
  emptyText: {
    color: colors.muted,
    textAlign: 'center',
    marginTop: 20,
    fontStyle: 'italic',
  },
  fixedCostsCard: {
    marginTop: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 10,
    backgroundColor: colors.surface,
    padding: 14,
  },
  fixedHelp: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 8,
  },
  buttonSecondary: {
    backgroundColor: colors.warning,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
});
